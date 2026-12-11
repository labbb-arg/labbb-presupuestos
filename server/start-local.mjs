import { mkdirSync, chmodSync, lstatSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { openLicenseRepository } from './license-sqlite.mjs';
import { createLicenseCore } from './license-core.mjs';
import { createActivationServer } from './activation-http.mjs';
import { createOfflineGrantSigner } from './offline-grant.mjs';

const secret = process.env.LABBB_ADMIN_SECRET;
const origin = process.env.LABBB_LOCAL_ORIGIN || 'http://127.0.0.1:5178';
if (!secret || !/^[A-Za-z0-9_-]{43}$/.test(secret)) throw new Error('Set a randomly generated 32-byte base64url LABBB_ADMIN_SECRET in the local environment.');
if (!['http://127.0.0.1:5178','http://127.0.0.1:4178'].includes(origin)) throw new Error('Only the configured loopback development origins are supported.');
process.umask(0o077);
const directory = resolve(process.env.LABBB_LOCAL_DATA_DIR || '.labbb-local');
mkdirSync(directory,{recursive:true,mode:0o700});
if (!lstatSync(directory).isDirectory()) throw new Error('Data directory must be a real directory.');
chmodSync(directory,0o700);
// Optional test/deployment key is supplied externally, never generated into the repository.
const keyFile = process.env.LABBB_OFFLINE_PRIVATE_KEY_FILE;
const offlineGrantSigner = keyFile ? createOfflineGrantSigner(readFileSync(keyFile), origin) : undefined;
const repository = openLicenseRepository(join(directory,'licenses.sqlite'));
const server = createActivationServer(createLicenseCore(repository),{adminSecret:secret,origin,secureCookies:false,offlineGrantSigner});
server.on('error',()=>{repository.close();process.exitCode=1;console.error('Local activation service could not start.');});
server.listen(8787,'127.0.0.1',()=>console.log('Local activation service ready on loopback port 8787.'));
let closing=false;
function shutdown(){
  if(closing) return;
  closing=true;
  server.close(()=>repository.close());
}
process.on('SIGINT',shutdown);
process.on('SIGTERM',shutdown);
