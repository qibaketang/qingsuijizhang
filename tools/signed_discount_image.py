"""Replay the entirely synthetic bookshop image through the signed app on Qingsui36."""
from emulator_checks import *
from ocr_review_checks import fields,ui
from hashlib import sha256
verify_device()
proof=json.loads((out/'signed-order-1113.json').read_text('utf8'))
assert proof['version']=='1.1.13' and proof['retained']==1210
installed=shell('dumpsys','package',app)
assert 'DEBUGGABLE' not in installed
assert 'firstInstallTime='+json.loads((out/'upgrade-start.json').read_text('utf8'))['installed'] in installed
path=shell('pm','path',app).split('package:')[1]
assert path.startswith('/data/app/') and path.endswith('/base.apk')
assert shell('sha256sum',path).split()[0]==proof['sha256']
fixtureFile=out/'avd-1110-discount-blocked.png'
assert sha256(fixtureFile.read_bytes()).hexdigest()=='ab0c3c73b5fd9929c6faee87ee6caf14e35635676d50b4b1e003a59a3b0a8e4e'
name='Qingsui1113-test-discount.png'
img='/sdcard/Download/'+name
command('push',fixtureFile,img)
shell('am','broadcast','-a','android.intent.action.MEDIA_SCANNER_SCAN_FILE','-d','file://'+img)
time.sleep(1)
target='content://media/external/images/media'
listing=command('exec-out','content','query','--uri',target,'--projection','_id','--where',"_display_name='"+name+"'")
ids=re.findall('_id=([0-9]+)',listing)
assert len(ids)==1
uri=target+'/'+ids[0]
launch=shell('am','start','-W','-n',app+'/'+app+'.MainActivity','-a','android.intent.action.SEND','-t','image/png','-d',uri,'--grant-read-uri-permission','--eu','android.intent.extra.STREAM',uri)
assert 'Status: ok' in launch
time.sleep(4)
find('核对并填写账单')
snapshot('1113-bookshop-preview')
tap('核对并填写账单')
find('确认入账')
data=[v for v,_ in fields()]
print('Synthetic form',data[:4],flush=True)
snapshot('1113-bookshop-form')
assert data[:3]==['58.75','湖畔书店','图书'] and '4.25' in data
find('截图中的交易状态不清晰',True)
for _ in range(2):
    shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.8)
start()
find('切换账本，当前Demo',True)
tap('我的')
find('已记录 1210 条账单',True)
home()
(out/'signed-bookshop-1113.json').write_text(json.dumps(dict(sha256=proof['sha256'],price=5875,discount=425,retained=1210,warning=True),indent=2),'utf8')
print('PASS prefill, warning and cancellation',flush=True)
