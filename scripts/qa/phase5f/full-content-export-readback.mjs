// Inspect the real browser download independently of the JavaScript ZIP writer.
// Send the archive and manifest through a private pipe to Python.
import { spawn } from 'node:child_process';

export async function verifyContentArchive(bytes, manifest, fixture) {
  const code = `import sys,json,zipfile,hashlib,io
source=json.loads(sys.stdin.buffer.readline()); raw=sys.stdin.buffer.read()
with zipfile.ZipFile(io.BytesIO(raw)) as z:
 assert z.testzip() is None
 assert len(z.namelist())==len(set(z.namelist()))
 m=json.loads(z.read('export-manifest.json')); warnings=json.loads(z.read('export-warnings.json'))
 assert m['schemaVersion']==26 and m['archiveWriter']==1
 assert m['tables'].keys()==source['manifest']['tables'].keys()
 assert m['artifacts'].keys()==source['manifest']['artifacts'].keys()
 assert len(m['blobs'])==len(source['manifest']['blobs'])
 expected={'export-manifest.json','export-warnings.json'}
 for name,meta in m['tables'].items():
  data=z.read(meta['path']); expected.add(meta['path'])
  assert json.loads(data)==source['manifest']['tables'][name]
  assert len(data)==meta['byteSize'] and hashlib.sha256(data).hexdigest()==meta['sha256']
  assert len(json.loads(data))==meta['rowCount']
 for name,meta in m['artifacts'].items():
  data=z.read(meta['path']); expected.add(meta['path'])
  assert json.loads(data)==source['manifest']['artifacts'][name]['value']
  assert len(data)==meta['byteSize'] and hashlib.sha256(data).hexdigest()==meta['sha256']
 packaged=0; copies=0; failed=[]
 for entry,original in zip(m['blobs'],source['manifest']['blobs']):
  assert entry['locatorId']==original['locatorId'] and 'downloadUrl' not in entry
  assert entry['expectedByteSize']==original['expectedByteSize']
  assert entry['expectedSha256']==original['expectedSha256']
  if entry['outcome']!='packaged':
   assert entry['path'] is None; failed.append(entry); continue
  expected.add(entry['path']); data=z.read(entry['path']); digest=hashlib.sha256(data).hexdigest(); packaged+=1
  assert entry['expectedByteSize'] is None or len(data)==entry['expectedByteSize']
  assert entry['expectedSha256'] is None or digest==entry['expectedSha256'].lower()
  if digest==source['fixture']['sha256']:
   assert len(data)==source['fixture']['byteSize']; copies+=1
 assert copies>=1
 assert len(warnings)==len(failed)
 for entry in failed:
  assert any(w['locatorId']==entry['locatorId'] and w['code']==entry['outcome'] for w in warnings)
 assert {x.filename for x in z.infolist() if not x.is_dir()}==expected
 print(json.dumps({'schemaVersion':m['schemaVersion'],'tablesCompared':len(m['tables']),'artifactsCompared':len(m['artifacts']),
  'packagedAssets':packaged,'exactFixtureCopies':copies,'warningCodes':[w['code'] for w in warnings],
  'tableRowsExact':True,'allDeclaredHashesAndCrcVerified':True,'closedZipInventory':True}))`;
  return await new Promise((accept, fail) => {
    const child = spawn('python3', ['-I', '-c', code], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '', stderr = ''; const timer = setTimeout(() => { child.kill(); fail(new Error('Independent ZIP readback exceeded 20 seconds')); }, 20000);
    child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
    child.once('error', error => { clearTimeout(timer); fail(error); });
    child.once('close', status => { clearTimeout(timer); if (status !== 0) fail(new Error(`Independent ZIP readback failed: ${stderr}`)); else { try { accept(JSON.parse(stdout)); } catch (error) { fail(error); } } });
    child.stdin.on('error', error => { clearTimeout(timer); fail(error); });
    child.stdin.write(`${JSON.stringify({ manifest, fixture })}\n`); child.stdin.end(bytes);
  });
}
