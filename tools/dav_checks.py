"""Test the WebDAV client with a loopback-only disposable HTTPS fixture.
Uses the dedicated Android test image, named test account, no external cloud.
Run after build-dav-fixture.ps1 and backup_checks.py.
"""
from emulator_checks import *
import base64, threading, ssl
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
verify_device()
folder=base/'.tooling'/'mock-dav'
expected=[1680,2540,520,3650,5730]
data=state()
assert [r.get('cents') for r in data['records']]==expected and not data['auto']['enabled']
assert len(data['books'])==1 and not data['accounts']
assert 'local_dav_test' in str(__import__('zipfile').ZipFile(base/'.tooling/dav-fixture-build/outputs/apk/debug/app-debug.apk').namelist())
port=18563
url='https://localhost:18563/test/'
syncpass='CloudTest912'
account='demo'
credential='GeneratedTest825'
token='Basic '+base64.b64encode((account+':'+credential).encode()).decode()
class Remote:
    version=0
    data=b''
    calls=[]
    reject=False
    def tag(self):return '"rev'+str(self.version)+'"'
remote=Remote()
class Server(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def done(self,code,body=b''):
        print('local fixture',self.command,code,flush=True)
        remote.calls.append((self.command,code))
        self.send_response(code)
        self.send_header('Content-Type','application/octet-stream')
        self.send_header('Content-Length',str(len(body)))
        if remote.data:self.send_header('ETag',remote.tag())
        self.end_headers()
        if body and self.command!='HEAD':self.wfile.write(body)
    def handle_request(self):
        if self.path!='/test/qingsui-v1.qsbackup':return self.done(400)
        if self.headers.get('Authorization')!=token:return self.done(401)
        if self.command=='PUT':
            n=int(self.headers.get('Content-Length','0'))
            if not 52<n<350000:return self.done(413)
            body=self.rfile.read(n)
            if not body.startswith(b'QINGSUI1') or any(n in body for n in [b'ledger.json',b'notification',b'booked',b'TEST20261225']):return self.done(400)
            ok=self.headers.get('If-Match')==remote.tag() if remote.data else self.headers.get('If-None-Match')=='*'
            if not ok or remote.reject:return self.done(412)
            remote.data=body
            remote.version+=1
            return self.done(201 if remote.version==1 else 204)
        if self.command in ('GET','HEAD'):
            if not remote.data:return self.done(404)
            return self.done(200,remote.data)
        return self.done(405)
    do_PUT=do_GET=do_HEAD=handle_request
def fields():
    time.sleep(.5)
    shell('uiautomator','dump','/sdcard/qingsui-test-layout.xml')
    return [center(n) for n in ET.fromstring(command('exec-out','cat','/sdcard/qingsui-test-layout.xml')).iter('node') if n.get('class')=='android.widget.EditText' and n.get('bounds')!='[0,0][0,0]']
def enter(field,value):
    pos=fields()[field]
    shell('input','tap',*pos)
    time.sleep(.45)
    shell('input','text',value)
    time.sleep(.4)
    if "mInputShown=true" in shell('dumpsys','input_method'):shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.4)
def wait_call(method,code):
    for i in range(30):
        if remote.calls and remote.calls[-1]==(method,code):return
        time.sleep(.2)
    snapshot('dav-issue')
    raise AssertionError(('unexpected local requests',remote.calls))
def private_preferences():
    return command('exec-out','run-as',app,'cat','shared_prefs/device.xml')
def show_page():
    shell("am","force-stop",app)
    start()
    tap('我的')
    tap('云同步',True)
def function_test():
    show_page()
    assert 'davUrl' not in private_preferences(),'Test image has existing WebDAV configuration.'
    enter(0,url)
    enter(1,account)
    enter(2,credential)
    tap('保存并连接')
    tap('连接')
    wait_call('HEAD',404)
    time.sleep(1.5)
    assert credential not in private_preferences() and 'davSecret' in private_preferences()
    snapshot('dav-connected')
    enter(-1,syncpass)
    tap('上传本机版本',True)
    wait_call('GET',404)
    time.sleep(.6)
    enter(-1,syncpass)
    tap('确定')
    tap('上传本机版本')
    wait_call('PUT',201)
    first=remote.data
    print('First encrypted upload, correct no-overwrite condition, credential stored separately.',flush=True)
    show_page()
    enter(-1,syncpass)
    tap('上传本机版本',True)
    wait_call('GET',200)
    tap('上传本机版本')
    wait_call('PUT',204)
    assert remote.version==2 and remote.data!=first
    print('Device key survived restart. Server accepted exact version.',flush=True)
    time.sleep(.8)
    remote.reject=True
    enter(-1,syncpass)
    tap('上传本机版本',True)
    wait_call('GET',200)
    tap('上传本机版本')
    wait_call('PUT',412)
    assert remote.version==2
    time.sleep(.7)
    snapshot('dav-conflict')
    remote.reject=False
    tap('取回云端版本',True)
    wait_call('GET',200)
    tap('恢复并替换')
    time.sleep(1.1)
    restored=state()
    assert restored['records']==data['records'] and restored['inbox']==data['inbox']
    show_page()
    shell("input","swipe",425,1350,425,470,560)
    time.sleep(.6)
    tap("断开云盘")
    tap("断开")
    time.sleep(.8)
    assert 'davSecret' not in private_preferences() and 'davUrl' not in private_preferences()
    print('Version conflict blocked, restore verified and account disconnected.',flush=True)
    (out/'dav-report.json').write_text(json.dumps(remote.calls),encoding='utf8')

context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain(folder/'res/raw/local_certificate.pem',folder/'server.key')
with ThreadingHTTPServer(('127.0.0.1',port),Server) as server:
    server.socket=context.wrap_socket(server.socket,server_side=True)
    thread=threading.Thread(target=server.serve_forever,daemon=True)
    binding='tcp:'+str(port)
    command('reverse','--no-rebind',binding,binding)
    thread.start()
    try:function_test()
    except Exception:
        snapshot('dav-issue')
        raise
    finally:
        server.shutdown()
        command('reverse','--remove',binding)
