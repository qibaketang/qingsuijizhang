"""Signed in-place update on a dedicated emulator. Never run on an ordinary device."""
import hashlib,sys,json,time,zipfile
from emulator_checks import (app,base,command,fixture,find,out,shell,snapshot,start,tap,test,verify_device)
from fixture_guard import remove_debug_fixture
verify_device()
old=base/'交付/历史版本/1.1.4/青穗记账-v1.1.4.apk'
new=base/'交付/历史版本/1.1.5/青穗记账-v1.1.5.apk'
digest=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
assert digest(old)=='dc5c5307a5e7e2f76688ecb61a8d267b53f06b74c507b5e55cd6722b57fdd12a'
with zipfile.ZipFile(new) as z:
    sources=json.loads(z.read('assets/sources.json'))
    assert len(sources)==12 and not any('qingsui.ledger' in src[2] for src in sources)
    assert not any(path.endswith(('.p12','.key','.pem','.dpapi','.qsbackup')) or 'local_dav_test' in path for path in z.namelist())
    # This baseline is pinned to the archived APK. The working UI has moved on.
    assert digest(new)=='b0046dd784c860c65c9a0c0caf5a205d2f9b831b2fca7163c3fa53e37bae30ca'
    for name in ['app.css','app.js','ledger.js','index.html','sources.json']:
        assert z.read('assets/'+name)

def verify_version(version):
    info=shell('dumpsys','package',app)
    assert 'DEBUGGABLE' not in info and 'versionName='+version in info and 'targetSdk=35' in info
    return next(line.split('=',1)[1].strip() for line in info.splitlines() if 'firstInstallTime=' in line)

def cold():
    shell('am','force-stop',app)
    start()
    time.sleep(1.5)
    assert shell('pidof',app)

def back():
    shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.6)

def check_retained():
    cold()
    find('36.50',True)
    snapshot('updated-home')
    tap('我的')
    find('已记录 1 条账单',True)
    snapshot('updated-count')
    print('One OCR receipt and its total survived an in-place update and cold start.',flush=True)

if '--resume' not in sys.argv:
    if 'package:'+app in shell('pm','list','packages',app).splitlines():remove_debug_fixture()
    assert 'Success' in command('install',old,timeout=90)
    before=verify_version('1.1.4')
    print('Original release installed',before,flush=True)
    cold()
    find('从第一笔收支开始')
    assert shell('pm','path',test)
    fixture(7,10)
    find('36.50',True)
    snapshot('before-update-ocr')
    tap('核对并填写账单')
    tap('确认入账')
    time.sleep(1)
    cold()
    find('36.50',True)
    snapshot('before-update-home')
    print('Created one synthetic 36.50 CNY record on 1.1.4.',flush=True)
    (out/'upgrade-start.json').write_text(json.dumps({'installed':before,'old':digest(old),'amount':3650}),'utf8')
else:
    pre=json.loads((out/'upgrade-start.json').read_text('utf8'))
    before=pre['installed']
    assert pre['old']==digest(old) and pre['amount']==3650
    assert 'DEBUGGABLE' not in shell('dumpsys','package',app)
if '--ui' not in sys.argv:
    print('Installing signed update with -r',flush=True)
    response=command('install','-r',new,timeout=90)
    print(response,flush=True)
    assert 'Success' in response
after=verify_version('1.1.5')
assert before==after
check_retained()
tap('自动记账')
find('启用自动记账',True)
snapshot('updated-auto')
tap('付款页辅助识别',True)
find('打开账单详情时弹出确认页',True)
snapshot('updated-access')
shell('input','swipe',340,1420,340,540,450)
time.sleep(1)
find('微信单次补识别',True)
snapshot('updated-wechat')
tap('体验详情弹窗',True)
find('29.80',True)
snapshot('updated-lab')
shell("input","swipe",350,1360,350,520,450)
time.sleep(.9)
tap('预览详情确认页')
find('完成预览',True)
snapshot('updated-sheet')
tap('取消')
back()
back()
back()
back()
cold()
find('36.50',True)
tap('我的')
find('已记录 1 条账单',True)
tap('数据备份')
find('导出完整备份',True)
snapshot('updated-backup')
print('PASS 1.1.4 -> 1.1.5, package, release source list, first installation timestamp, total, confirmation preview and backup UI.',flush=True)
(out/'release-report.json').write_text(json.dumps({
    'sha256':digest(new),'oldSha256':digest(old),'version':'1.1.5','sdk':int(shell('getprop','ro.build.version.sdk')),
    'signatureType':'release','ocr':True,'applications':len(sources),'upgrade':True,'sameInstallTime':before==after,
    'preservedAmount':3650,'recordCount':1,'previewCancelled':True},ensure_ascii=False,indent=2),'utf8')
