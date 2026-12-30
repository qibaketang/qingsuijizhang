"""Install the signed delivery on the project's own emulator after the synthetic debug tests.
Only the known disposable debug installation may be replaced.
"""
from emulator_checks import *
import zipfile,hashlib
verify_device()
artifact=base/'交付'/'青穗记账-v1.1.6.apk'
checksum=hashlib.sha256(artifact.read_bytes()).hexdigest()
print('Checking delivery',checksum,flush=True)
with zipfile.ZipFile(artifact) as z:
    sources=json.loads(z.read('assets/sources.json'))
    assert len(sources)==12 and not any(src[2]==test for src in sources)
    assert not any(p.endswith('.pem') or 'local_dav_test' in p for p in z.namelist())
    for name in ['app.css','app.js','ledger.js','index.html','sources.json','receipt.js','receipt.html']:
        assert z.read('assets/'+name)==(base/'app/src/main/assets'/name).read_bytes(),name
if '--resume' not in sys.argv:
    if shell('pm','path',app):
        assert 'DEBUGGABLE' in shell('dumpsys','package',app)
        data=state()
        assert len(data['books'])==1 and not data['accounts'] and not data['auto']['enabled']
        assert [r['cents'] for r in data['records']]==[1680,2540,520,3650,5730]
        assert not data['plans'] and not data['debts'] and not data['holdings']
        assert 'Success' in command('uninstall',app)
    ans=command('install',artifact,timeout=100)
    print('Clean install',ans,flush=True)
    assert 'Success' in ans
info=shell('dumpsys','package',app)
assert 'DEBUGGABLE' not in info and 'versionName=1.1.6' in info and 'targetSdk=35' in info
def cold():
    shell('am','force-stop',app)
    start()
    assert shell('pidof',app)
def back():
    shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.7)
cold()
find('从第一笔收支开始')
snapshot('release-home')
tap('设置自动记账')
find('启用自动记账')
snapshot('release-auto')
tap('通知栏设置')
find('系统通知使用权',True)
snapshot('release-notification')
back()
tap('自动记账支持的应用',True)
find('支付宝',True)
find('微信',True)
snapshot('release-apps')
back()
shell("input","swipe",420,1360,420,380,450)
time.sleep(.8)
tap('测试识别规则',True)
tap('购物优惠')
find('3.99',True)
snapshot('release-lab')
cold()
find('从第一笔收支开始')
print('Release starts empty, settings and receipt preview work, no test entry saved.',flush=True)
if shell('pm','path',test):
    fixture(7,9)
    find('36.50',True)
    snapshot('release-ocr')
    tap('核对并填写账单')
    tap('确认入账')
    time.sleep(1)
    cold()
    find('36.50',True)
    snapshot('release-booked')
    print('Shared device image processed, 36.50 payment confirmed and persisted after restart.',flush=True)
tap('我的')
tap('数据备份')
find('导出完整备份')
snapshot('release-backup')
print('PASS release smoke test',checksum,flush=True)
(out/'clean-install-report.json').write_text(json.dumps({'sha256':checksum,'sdk':int(shell('getprop','ro.build.version.sdk')),'applications':len(sources),'version':'1.1.6','signatureType':'release','screens':['home','auto','notification','apps','lab','backup'],'ocr':bool(shell('pm','path',test))},indent=2),encoding='utf8')
