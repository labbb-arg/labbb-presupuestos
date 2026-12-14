import { lstatSync, readFileSync } from 'node:fs';
import { createS3BackupStorage } from './backup-s3-storage.mjs';

function readPrivateSecret(filename){
  if(typeof filename!=='string'||!filename) throw Error('Missing private credential file');
  const stat=lstatSync(filename);
  if(!stat.isFile()||(stat.mode&0o077)!==0||stat.size<1||stat.size>4096) throw Error('Invalid private credential file');
  const secret=readFileSync(filename,'utf8').trim();
  if(!/^[A-Za-z0-9_+\/=-]{16,256}$/.test(secret)) throw Error('Invalid credential format');
  return secret;
}
export function createR2BackupRuntime({sdk,env=process.env}){
  const account=env.LABBB_R2_ACCOUNT_ID;
  const bucket=env.LABBB_R2_BUCKET;
  if(typeof account!=='string'||!/^[a-f0-9]{32}$/.test(account)) throw Error('Invalid R2 account identifier');
  if(typeof bucket!=='string'||!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) throw Error('Invalid R2 bucket');
  if(typeof sdk?.S3Client!=='function'||typeof sdk?.PutObjectCommand!=='function'||typeof sdk?.GetObjectCommand!=='function') throw Error('Reviewed S3 SDK required');
  const accessKeyId=readPrivateSecret(env.LABBB_R2_ACCESS_KEY_FILE);
  const secretAccessKey=readPrivateSecret(env.LABBB_R2_SECRET_KEY_FILE);
  const client=new sdk.S3Client({
    region:'auto',
    endpoint:'https://'+account+'.r2.cloudflarestorage.com',
    forcePathStyle:true,
    credentials:{accessKeyId,secretAccessKey},
    maxAttempts:2,
    requestChecksumCalculation:'WHEN_REQUIRED',
    responseChecksumValidation:'WHEN_REQUIRED'
  });
  try {
    const storage=createS3BackupStorage({client,PutObjectCommand:sdk.PutObjectCommand,GetObjectCommand:sdk.GetObjectCommand,bucket});
    return {storage,close(){client.destroy();}};
  } catch(error){client.destroy();throw error;}
}
