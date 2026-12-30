"""Self-test in the signed Android 16 fixture, with the synthetic ledger only."""
from emulator_checks import *
from ocr_review_checks import ui
import hashlib

verify_device()
version=json.loads((base/'package.json').read_text('utf8'))['version']
suffix=version.replace('.','')
report=json.loads((out/('signed-order-'+suffix+'.json')).read_text('utf8'))
assert report['version']==version and report['retained']==1210
info=shell('dumpsys','package',app)
assert 'firstInstallTime='+json.loads((out/'upgrade-start.json').read_text('utf8'))['installed'] in info
assert 'DEBUGGABLE' not in info and 'versionName='+version in info
apk=shell('pm','path',app).split('package:')[1]
assert apk.startswith('/data/app/') and apk.endswith('/base.apk')
assert shell('sha256sum',apk).split()[0]==report['sha256']==hashlib.sha256((base/'交付'/('青穗记账-v'+version+'.apk')).read_bytes()).hexdigest()
svc=app+'/'+app+'.ReceiptAccessibility'
def setting(key):return shell('settings','get','secure',key)
def has():return '青穗记账 · 核对账单' in shell('dumpsys','window','windows')
def button(label):
    items=[n for n in ui().iter('node') if label in n.get('text','') or label in n.get('content-desc','')]
    return bool(items)
def back():
    shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.75)
def count():
    shell('am','force-stop',app)
    start()
    find('切换账本，当前Demo',True)
    tap('我的')
    find('已记录 1210 条账单',True)
def launch():
    count()
    tap('自动记账',True)
    tap('付款页辅助识别',True)
key='enabled_accessibility_services'
assert setting(key)=='null' and setting('accessibility_enabled')=='0'
launch()
if button('请先启用自动记账'):
    tap('读取付款结果页')
    tap('打开系统设置')
    tap('同意开启')
    time.sleep(1)
    back()
    find('测试系统弹窗',True)
assert setting(key)=='null' and setting('accessibility_enabled')=='0'
assert not has()
assert shell('wm','size').endswith('780x1688')
trigger=find('测试系统弹窗',True)
assert 120<trigger[0]<740 and 850<trigger[1]<1450
try:
    shell('settings','put','secure',key,svc)
    shell('settings','put','secure','accessibility_enabled','1')
    time.sleep(1.6)
    # uiautomator temporarily disconnects this accessibility service. For
    # the duration of the probe observe WindowManager only.
    snapshot(suffix+'-probe-connected')
    shell('input','tap',*trigger)
    for _ in range(18):
        if has():break
        time.sleep(.25)
    assert has(),'Signed package did not open the review overlay'
    time.sleep(2)
    assert has()
    shell('input','tap',572,1522)
    time.sleep(.85)
    assert not has(),'Preview did not dismiss'
    snapshot(suffix+'-probe-confirmed')
finally:
    verify_device()
    if setting(key)==svc:
        shell('settings','delete','secure',key)
        shell('settings','put','secure','accessibility_enabled','0')
assert setting(key)=='null' and setting('accessibility_enabled')=='0'
find('测试成功，已关闭示例，未写入账本',True)
tap('读取付款结果页')
back()
tap('启用自动记账',True)
tap('付款页辅助识别',True)
find('请先返回开启自动记账',True)
count()
snapshot(suffix+'-probe-count')
home()
result=dict(sha256=report['sha256'],retained=1210,closed=True,serviceRestored=True)
(out/('signed-probe-'+suffix+'.json')).write_text(json.dumps(result,indent=2),'utf8')
print('PASS signed preview, service restored, 1210 records after restart',flush=True)
