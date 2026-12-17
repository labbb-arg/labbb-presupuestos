import { DatabaseSync } from 'node:sqlite';

// Use a private, dedicated local directory outside the web root in production.
export function openLicenseRepository(filename) {
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = FULL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS licenses (
      id TEXT PRIMARY KEY NOT NULL,
      payment_reference TEXT NOT NULL UNIQUE,
      activation_hash TEXT NOT NULL UNIQUE,
      activation_expires INTEGER NOT NULL,
      redeemed_at INTEGER,
      revoked_at INTEGER
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      session_hash TEXT PRIMARY KEY NOT NULL,
      license_id TEXT NOT NULL REFERENCES licenses(id),
      expires INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sessions_license ON sessions(license_id);
  `);
  const issue = db.prepare('INSERT INTO licenses (id,payment_reference,activation_hash,activation_expires) VALUES (?,?,?,?)');
  const claim = db.prepare('UPDATE licenses SET redeemed_at=? WHERE activation_hash=? AND redeemed_at IS NULL AND revoked_at IS NULL AND activation_expires>? RETURNING id');
  const sessionInsert = db.prepare('INSERT INTO sessions (session_hash,license_id,expires) VALUES (?,?,?)');
  const verify = db.prepare('SELECT 1 AS active FROM sessions s JOIN licenses l ON l.id=s.license_id WHERE s.session_hash=? AND s.expires>? AND l.revoked_at IS NULL');
  const activeExpiry = db.prepare('SELECT s.expires FROM sessions s JOIN licenses l ON l.id=s.license_id WHERE s.session_hash=? AND s.expires>? AND l.revoked_at IS NULL');
  const renew = db.prepare('UPDATE sessions SET expires=MAX(expires,?) WHERE session_hash=? AND expires>? AND EXISTS (SELECT 1 FROM licenses l WHERE l.id=sessions.license_id AND l.revoked_at IS NULL) RETURNING expires');
  const revoke = db.prepare('UPDATE licenses SET revoked_at=? WHERE id=? AND revoked_at IS NULL');
  const reset = db.prepare('UPDATE licenses SET activation_hash=?, activation_expires=?, redeemed_at=NULL WHERE id=? AND revoked_at IS NULL RETURNING id');
  const deleteSessions = db.prepare('DELETE FROM sessions WHERE license_id=?');
  db.exec('CREATE TABLE IF NOT EXISTS license_recoveries (id INTEGER PRIMARY KEY, license_id TEXT NOT NULL REFERENCES licenses(id), recovered_at INTEGER NOT NULL) STRICT;');
  const auditRecovery = db.prepare('INSERT INTO license_recoveries (license_id,recovered_at) VALUES (?,?)');
  // Transactional outbox: triggers participate in the same commit as the mutation.
  db.exec(`
    CREATE TABLE IF NOT EXISTS backup_events (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      license_id TEXT NOT NULL REFERENCES licenses(id),
      kind TEXT NOT NULL CHECK(kind IN ('purchase','activation','recovery','revocation','renewal')),
      created_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS backup_checkpoint (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1),
      confirmed_seq INTEGER NOT NULL,
      confirmed_at INTEGER
    ) STRICT;
    INSERT OR IGNORE INTO backup_checkpoint VALUES (1,0,NULL);
    CREATE TRIGGER IF NOT EXISTS backup_purchase AFTER INSERT ON licenses BEGIN
      INSERT INTO backup_events(license_id,kind,created_at) VALUES(NEW.id,'purchase',unixepoch()*1000);
    END;
    CREATE TRIGGER IF NOT EXISTS backup_activation AFTER INSERT ON sessions BEGIN
      INSERT INTO backup_events(license_id,kind,created_at) VALUES(NEW.license_id,'activation',unixepoch()*1000);
    END;
    CREATE TRIGGER IF NOT EXISTS backup_recovery AFTER INSERT ON license_recoveries BEGIN
      INSERT INTO backup_events(license_id,kind,created_at) VALUES(NEW.license_id,'recovery',NEW.recovered_at);
    END;
    CREATE TRIGGER IF NOT EXISTS backup_revocation AFTER UPDATE OF revoked_at ON licenses
      WHEN OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL BEGIN
      INSERT INTO backup_events(license_id,kind,created_at) VALUES(NEW.id,'revocation',NEW.revoked_at);
    END;
    CREATE TRIGGER IF NOT EXISTS backup_renewal AFTER UPDATE OF expires ON sessions
      WHEN NEW.expires>OLD.expires BEGIN
      INSERT INTO backup_events(license_id,kind,created_at) VALUES(NEW.license_id,'renewal',unixepoch()*1000);
    END;
  `);
  const backupStatus = db.prepare(`SELECT c.confirmed_seq AS confirmedSeq,c.confirmed_at AS confirmedAt,
    COALESCE(MAX(e.seq),c.confirmed_seq) AS latestSeq,
    COUNT(CASE WHEN e.kind!='renewal' THEN 1 END) AS criticalPending,
    COUNT(e.seq) AS pending FROM backup_checkpoint c
    LEFT JOIN backup_events e ON e.seq>c.confirmed_seq WHERE c.singleton=1`);
  const confirmBackup = db.prepare(`UPDATE backup_checkpoint SET confirmed_seq=?, confirmed_at=?
    WHERE singleton=1 AND confirmed_seq<=? AND ?<=COALESCE((SELECT MAX(seq) FROM backup_events),0)
    RETURNING confirmed_seq AS confirmedSeq, confirmed_at AS confirmedAt`);
  db.exec(`CREATE TABLE IF NOT EXISTS backup_catalog (
    object_key TEXT PRIMARY KEY NOT NULL,
    seq INTEGER NOT NULL CHECK(seq>=0),
    confirmed_at INTEGER NOT NULL,
    byte_length INTEGER NOT NULL CHECK(byte_length>0),
    checksum TEXT NOT NULL CHECK(length(checksum)=64)
  ) STRICT;`);
  const insertBackup = db.prepare('INSERT INTO backup_catalog VALUES (?,?,?,?,?)');
  const catalogList = db.prepare('SELECT object_key AS object,seq,confirmed_at AS confirmedAt,byte_length AS bytes,checksum FROM backup_catalog ORDER BY confirmed_at DESC,seq DESC');
  const catalogTotals = db.prepare('SELECT COUNT(*) AS copies,COALESCE(SUM(byte_length),0) AS bytes FROM backup_catalog');
  const list = db.prepare('SELECT id, payment_reference AS paymentReference, activation_expires AS activationExpires, redeemed_at AS redeemedAt, revoked_at AS revokedAt FROM licenses ORDER BY rowid DESC LIMIT ? OFFSET ?');
  return {
    backupStatus() { return backupStatus.get(); },
    listVerifiedBackups() { return catalogList.all().map(row=>({...row,verified:true})); },
    backupCatalogTotals() { return catalogTotals.get(); },
    recordVerifiedBackup({object,seq,confirmedAt,bytes,checksum}) {
      if(typeof object!=='string'||!/^licenses\/[0-9T-Z-]+-[0-9]+-[0-9a-f-]{36}\.enc$/.test(object)||
        !Number.isSafeInteger(seq)||seq<0||!Number.isSafeInteger(confirmedAt)||confirmedAt<0||
        !Number.isSafeInteger(bytes)||bytes<1||typeof checksum!=='string'||!/^[a-f0-9]{64}$/.test(checksum)) throw Error('Invalid verified backup metadata');
      db.exec('BEGIN IMMEDIATE');
      try {
        const checkpoint=confirmBackup.get(seq,confirmedAt,seq,seq);
        if(!checkpoint) throw Error('Checkpoint rejected');
        insertBackup.run(object,seq,confirmedAt,bytes,checksum);
        db.exec('COMMIT');
        return checkpoint;
      } catch(error){db.exec('ROLLBACK');throw error;}
    },
    confirmExternalBackup(seq, at) {
      if (!Number.isSafeInteger(seq)||seq<0||!Number.isSafeInteger(at)||at<0) throw Error('Invalid backup checkpoint');
      // Only the trusted backup worker may call this after verifying external persistence.
      return confirmBackup.get(seq,at,seq,seq) ?? null;
    },
    recoverAtomically(id, hash, expires, at) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const row = reset.get(hash, expires, id);
        if (row) {
          deleteSessions.run(id);
          auditRecovery.run(id, at);
        }
        db.exec('COMMIT');
        return Boolean(row);
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    list(limit, offset) { return list.all(limit, offset); },
    issue(record) {
      issue.run(record.id, record.paymentReference, record.activationHash, record.activationExpires);
    },
    redeemAtomically(hash, session, at) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const row = claim.get(at, hash, at);
        if (row) sessionInsert.run(session.sessionHash, row.id, session.expires);
        db.exec('COMMIT');
        return row?.id ?? null;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    renewSession(hash, at, expires) {
      const current = activeExpiry.get(hash, at);
      if (!current) return null;
      // Avoid a durable write on every heartbeat. Extend at most hourly,
      // or sooner for sessions configured with a shorter lifetime.
      const threshold = Math.min(3600000, Math.max(1, Math.floor((expires-at)/10)));
      if (expires-current.expires < threshold) return current.expires;
      // Recheck revocation and expiry in the write itself.
      return renew.get(expires, hash, at)?.expires ?? null;
    },
    isSessionActive(hash, at) { return Boolean(verify.get(hash, at)); },
    revoke(id, at) { revoke.run(at, id); },
    close() { db.close(); }
  };
}
