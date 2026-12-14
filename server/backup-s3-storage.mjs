// Inject an S3-compatible SDK client and its command constructors.
// Credentials, endpoint, TLS and retry configuration belong to the server runtime.
const MAX_BYTES=128*1024*1024+64;
const objectPattern=/^licenses\/[0-9T-Z-]+-[0-9]+-[0-9a-f-]{36}\.enc$/;
export function createS3BackupStorage({client,PutObjectCommand,GetObjectCommand,bucket,timeoutMs=30000}){
  if(typeof client?.send!=='function'||typeof PutObjectCommand!=='function'||typeof GetObjectCommand!=='function') throw Error('S3 client required');
  if(typeof bucket!=='string'||!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) throw Error('Invalid backup bucket');
  if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>120000) throw Error('Invalid storage timeout');
  function checkName(name){if(typeof name!=='string'||!objectPattern.test(name)) throw Error('Invalid backup object name');}
  return {
    async put(name,bytes){
      checkName(name);
      if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_BYTES) throw Error('Invalid encrypted backup size');
      const signal=AbortSignal.timeout(timeoutMs);
      await client.send(new PutObjectCommand({Bucket:bucket,Key:name,Body:bytes,ContentLength:bytes.length,ContentType:'application/octet-stream',IfNoneMatch:'*'}),{abortSignal:signal});
    },
    async get(name){
      checkName(name);
      const signal=AbortSignal.timeout(timeoutMs);
      const result=await client.send(new GetObjectCommand({Bucket:bucket,Key:name}),{abortSignal:signal});
      const body=result.Body;
      const abortBody=()=>body?.destroy?.(new Error('Backup download timed out'));
      signal.addEventListener('abort',abortBody,{once:true});
      try {
        signal.throwIfAborted();
        if(!body||typeof body[Symbol.asyncIterator]!=='function') throw Error('Missing backup response body');
        if(!Number.isSafeInteger(result.ContentLength)||result.ContentLength<1||result.ContentLength>MAX_BYTES) throw Error('Invalid backup response size');
        const chunks=[];let length=0;
        for await(const chunk of body){
          signal.throwIfAborted();
          const bytes=Buffer.from(chunk);length+=bytes.length;
          if(length>result.ContentLength||length>MAX_BYTES) throw Error('Backup response exceeds declared size');
          chunks.push(bytes);
        }
        signal.throwIfAborted();
        if(length!==result.ContentLength) throw Error('Incomplete backup response');
        return Buffer.concat(chunks,length);
      } finally {signal.removeEventListener('abort',abortBody);body?.destroy?.();}
    }
  };
}
