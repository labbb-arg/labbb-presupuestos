import { describe,it,expect,vi } from 'vitest';
import { Readable } from 'node:stream';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import { createS3BackupStorage } from '../server/backup-s3-storage.mjs';
class Put { constructor(public input:Record<string,unknown>){} }
class Get { constructor(public input:Record<string,unknown>){} }
const name='licenses/2026-12-14T00-00-00-000Z-1-12345678-1234-1234-1234-123456789abc.enc';
function fixture(){
 const send=vi.fn(async(command:Put|Get,_options:unknown)=>command instanceof Get?{ContentLength:3,Body:Readable.from([Buffer.from('abc')])}:{});
 return {send,storage:createS3BackupStorage({client:{send},PutObjectCommand:Put,GetObjectCommand:Get,bucket:'labbb-backups'})};
}
describe('S3 backup adapter contract',()=>{
 it('uses private bucket object keys, conditional creation and abort signals',async()=>{
  const {send,storage}=fixture();
  await storage.put(name,Buffer.from('abc'));
  expect(send.mock.calls[0][0].input).toMatchObject({Bucket:'labbb-backups',Key:name,IfNoneMatch:'*',ContentLength:3});
  expect(send.mock.calls[0][1]).toHaveProperty('abortSignal');
  expect(await storage.get(name)).toEqual(Buffer.from('abc'));
  expect(send.mock.calls[1][0].input).toEqual({Bucket:'labbb-backups',Key:name});
 });
 it('rejects unsafe keys and incomplete downloads',async()=>{
  const {send,storage}=fixture();
  await expect(storage.put('../private',Buffer.from('abc'))).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValueOnce({ContentLength:5,Body:Readable.from([Buffer.from('abc')])});
  await expect(storage.get(name)).rejects.toThrow('Incomplete');
 });
 it('propagates provider failure rather than reporting a successful upload',async()=>{
  const {send,storage}=fixture();
  send.mockRejectedValueOnce(new Error('provider unavailable'));
  await expect(storage.put(name,Buffer.from('abc'))).rejects.toThrow('provider unavailable');
 });
});
