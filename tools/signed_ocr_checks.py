"""Verify the signed build on the already seeded Qingsui36 emulator. No phone access."""
from ocr_review_checks import fields,ui
from emulator_checks import *
import hashlib
verify_device()
info=shell('dumpsys','package',app)
run=json.loads((out/'release-report.json').read_text('utf8'))
apk=base/'交付/历史版本/1.1.5/青穗记账-v1.1.5.apk'
assert run['sha256']==hashlib.sha256(apk.read_bytes()).hexdigest()
assert 'DEBUGGABLE' not in info and 'versionName=1.1.5' in info and run['upgrade']
assert 'firstInstallTime='+json.loads((out/'upgrade-start.json').read_text('utf8'))['installed'] in info
def launch():
    shell('am','force-stop',app)
    start()
    find('切换账本，当前Demo',True)
def count(n):
    launch()
    tap('我的')
    find('已记录 '+str(n)+' 条账单',True)
    tap('首页')
def back():
    shell('input','keyevent','KEYCODE_BACK');time.sleep(.55)
def confirm(name,amount,merchant,note):
    find('核对并填写账单',True)
    snapshot('signed-'+name+'-preview')
    tap('核对并填写账单')
    find('确认入账')
    values=[v for v,_ in fields()][:3]
    print(name,values,flush=True)
    assert values==[amount,merchant,note],values
    snapshot('signed-'+name+'-form')
    tap('确认入账')
    find('查看当天账单',True)
    find(amount,True)
    find(merchant,True)
    find('2026-11-12',True)
    snapshot('signed-'+name+'-saved')
    print('PASS saved '+name,flush=True)
stage=sys.argv[1] if len(sys.argv)>1 else 'all'
if stage=='all':
    count(1204)
    fixture(43,5)
    confirm('water','29.80','清泉自来水有限公司','水费缴纳')
if stage in ('all','pick'):
    count(1205)
    fixture(46,1.2)
    launch()
    tap('快捷记账',True)
    tap('识别付款截图',True)
    tap('选择付款截图',True)
    time.sleep(.85)
    tap('QingsuiFixture46-',True)
    time.sleep(3)
    confirm('picked','18.70','林记早餐店','早餐套餐')
if stage in ('all','pick','check'):
    count(1206)
    fixture(44,4)
    tap('核对并填写账单')
    find('确认入账')
    v=fields()
    assert v[0][0] in ('','请输入金额') and v[1][0]=='街角超市' and v[2][0]=='日用品',v
    snapshot('signed-incomplete')
    back();back()
    fixture(45,4)
    tap('核对并填写账单')
    find('月光超市',True)
    snapshot('signed-choices')
    tap('月光超市',True)
    values=fields()
    assert values[0][0]=='32.60' and values[1][0]=='月光超市',values
    snapshot('signed-choice-selected')
    back();back()
    count(1206)
    (out/'signed-ocr-115.json').write_text(json.dumps(dict(sha256=run['sha256'],picker=1870,share=2980,retained=1206,partial=True,choice=3260),indent=2),'utf8')
    print('PASS shared and picked receipts, partial and multiple amounts, unchanged after cancel, retained after process restart.')
