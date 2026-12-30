"""Exercise the signed release with the existing 1,210 synthetic transactions on Qingsui36 only."""
from emulator_checks import *
from ocr_review_checks import fields
from hashlib import sha256

verify_device()
version=json.loads((base/'package.json').read_text('utf8'))['version']
suffix=version.replace('.','')
released=base/'交付'/('青穗记账-v'+version+'.apk')
prior=json.loads((out/'signed-update-116.json').read_text('utf8'))
original=json.loads((out/'upgrade-start.json').read_text('utf8'))
assert prior['retained']==1210 and prior['monthTotal']==12072100139
def installed():
    verify_device()
    data=shell('dumpsys','package',app)
    assert 'DEBUGGABLE' not in data and 'firstInstallTime='+original['installed'] in data
    path=shell('pm','path',app).split('package:')[1]
    assert path.startswith('/data/app/') and path.endswith('/base.apk')
    return re.search(r'versionName=([\d.]+)',data)[1],shell('sha256sum',path).split()[0]
def retained(label):
    shell('am','force-stop',app)
    start()
    find('切换账本，当前Demo',True)
    find('120,721,001.39',True)
    snapshot(suffix+'-'+label+'-home')
    tap('我的')
    find('已记录 1210 条账单',True)
    snapshot(suffix+'-'+label+'-count')
    tap('首页')
    print('PASS',label,'1210 bills, unchanged monthly total',flush=True)
def back():
    shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.85)
def check_image(n,name,value):
    fixture(n,4)
    find('核对并填写账单',True)
    snapshot(suffix+'-'+name+'-preview')
    tap('核对并填写账单')
    find('确认入账')
    values=[v for v,_ in fields()]
    assert values[:len(value)]==value,values[:len(value)]
    snapshot(suffix+'-'+name+'-form')
    print('PASS',name,'forwarded',values[:len(value)],flush=True)
    return values
report=out/('signed-order-'+suffix+'.json')
before,old=installed()
checksum=sha256(released.read_bytes()).hexdigest()
result=dict(version=version,sdk=36,sha256=checksum)
if before!=version:
    if before=='1.1.6':assert old==prior['sha256']
    else:assert old==json.loads((out/('signed-order-'+before.replace('.','')+'.json')).read_text('utf8'))['sha256']
    retained('before')
    assert 'Success' in command('install','-r',released,timeout=120)
    assert (version,checksum)==installed()
    result.update(previous=before,old=old,updated=True)
    report.write_text(json.dumps(result,indent=2),'utf8')
else:
    result=json.loads(report.read_text('utf8'))
    assert result['sha256']==old and result['updated'] and result['version']==version
    if old!=checksum:
        assert result['retained']==1210 and result['sameInstall']
        retained('trial')
        assert 'Success' in command('install','-r',released,timeout=120)
        assert (version,checksum)==installed()
        result.update(priorTrialSha256=old,sha256=checksum)
        report.write_text(json.dumps(result,indent=2),'utf8')
retained('after')
check_image(43,'water',['29.80','清泉自来水有限公司','水费缴纳'])
tap('确认入账')
find('另记一笔')
snapshot(suffix+'-duplicate')
tap('取消')
back();back()
values=check_image(49,'coupon',['1585.69'])
assert '24.16' in values
back();back()
check_image(50,'refund',['26.58'])
back();back()
retained('restart')
assert (version,checksum)==installed()
home()
result.update(retained=1210,sameInstall=True,monthTotal=prior['monthTotal'],water=2980,
              duplicateCancelled=True,coupon=[158569,2416],refund=2658)
report.write_text(json.dumps(result,indent=2),'utf8')
print('PASS signed in-place update and image handoff, duplicate cancelled',flush=True)
