"""Run one independent replication with checked, process-scoped macOS power assertions."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

here=Path(__file__).resolve().parent
study=here
parser=argparse.ArgumentParser()
parser.add_argument('--check-power',action='store_true')
parser.add_argument('--model-dir',type=Path)
parser.add_argument('--server',type=Path)
parser.add_argument('--out',type=Path)
parser.add_argument('--port',type=int,default=18843)
args=parser.parse_args()
assert sys.platform=='darwin', 'This replication validates macOS caffeinate assertions.'
stamp=lambda:datetime.now(timezone.utc).isoformat()

def asserted(pid):
    output=subprocess.check_output(['/usr/bin/pmset','-g','assertions'],text=True)
    own=[line for line in output.splitlines() if f'pid {pid}(caffeinate)' in line]
    return {'idleSystemSleepPrevented':any('PreventUserIdleSystemSleep' in line for line in own),
            'systemSleepAssertion':any('PreventSystemSleep' in line for line in own)}

def check_file(path,expected):
    with path.open('rb') as data:
        assert hashlib.file_digest(data,'sha256').hexdigest()==expected,str(path.name)

guard=subprocess.Popen(['/usr/bin/caffeinate','-i','-s','-w',str(os.getpid())],
                       stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    for _ in range(50):
        before=asserted(guard.pid)
        if before['idleSystemSleepPrevented']:break
        if guard.poll() is not None:raise RuntimeError('caffeinate exited before acquiring a power assertion')
        time.sleep(.1)
    else:raise RuntimeError('No process-scoped idle-system-sleep prevention was registered')
    if args.check_power:
        print(json.dumps({'processScoped':True,**before}))
        sys.exit(0)
    if not(args.model_dir and args.server and args.out):parser.error('Specify --model-dir, --server and --out')
    assert 0<args.port<65536
    directory=args.out.resolve();binary=args.server.resolve()
    assert not directory.exists() and directory.parent.is_dir()
    info=directory.with_name(directory.name+'.power.json')
    log=directory.with_name(directory.name+'.llama.log')
    assert not log.exists() and not info.exists()
    identity=json.loads((study/'identity.json').read_text())
    assert identity['revisions'] == {'previous':'workshop-interpreter/18.1','retained':'workshop-interpreter/23.1','candidate':'workshop-interpreter/23.2'}
    check_file(binary,identity['runtime']['serverBinarySha256'])
    for shard in identity['runtime']['modelFiles']:
        supplied=args.model_dir/shard['name']
        assert supplied.stat().st_size==shard['size']
        check_file(supplied,shard['sha256'])
    # A healthy server with the right model alias could already occupy this port.
    # Bind-test it before launching, then check the actual child owns the listener.
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        probe.bind(('127.0.0.1',args.port))
    with log.open('xb') as logfile:
        cmd=[str(binary),'-m',str(args.model_dir/identity['runtime']['modelFiles'][0]['name']),
             '--host','127.0.0.1','--port',str(args.port),'--alias',identity['model'],'--ctx-size','4096',
             '--parallel','1','--no-webui','--offline']
        server=subprocess.Popen(cmd,stdout=logfile,stderr=subprocess.STDOUT)
        start=stamp()
        returncode=None
        try:
            for _ in range(120):
                if server.poll() is not None:raise RuntimeError('Local model exited before health check')
                try:
                    with urllib.request.urlopen(f'http://127.0.0.1:{args.port}/health',timeout=.75) as reply:
                        if json.load(reply)['status']=='ok':
                            owner=subprocess.run(['/usr/sbin/lsof','-nP','-a','-p',str(server.pid),
                                                  '-iTCP:'+str(args.port),'-sTCP:LISTEN','-Fp'],
                                                 capture_output=True,text=True,timeout=5)
                            if owner.returncode==0 and 'p'+str(server.pid) in owner.stdout.splitlines():break
                except OSError:pass
                time.sleep(.5)
            else:raise RuntimeError('Local model health deadline exceeded')
            before=asserted(guard.pid)
            assert before['idleSystemSleepPrevented']
            child=subprocess.run([shutil.which('node') or 'node',str(study/'collect.mjs'),str(directory),str(args.port)])
            returncode=child.returncode
        finally:
            after=asserted(guard.pid)
            server.terminate()
            try:server.wait(10)
            except subprocess.TimeoutExpired:server.kill();server.wait()
            receipt={'command':'caffeinate -i -s -w <collector-parent-pid>','startedUtc':start,'endedUtc':stamp(),
                     'before':before,'after':after,'guardStillRunning':guard.poll() is None,
                     'collectorExit':returncode}
            with info.open('x') as out:json.dump(receipt,out,indent=2);out.write('\n')
        assert after['idleSystemSleepPrevented'] and receipt['guardStillRunning'],'Power assertion missing at completion'
        sys.exit(returncode)
finally:
    guard.terminate()
    guard.wait()
