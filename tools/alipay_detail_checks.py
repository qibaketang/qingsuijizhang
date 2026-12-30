"""A synthetic container with an early list link followed by one transaction, only on Qingsui36."""
from receipt_sequence_checks import *

verify_device()
key='enabled_accessibility_services'
def enabled():return shell('settings','get','secure',key)
def switch(on):
    verify_device()
    if on:
        assert enabled() in ('null','',access)
        shell('settings','put','secure',key,access)
        shell('settings','put','secure','accessibility_enabled','1')
    elif enabled()==access:
        shell('settings','delete','secure',key)
        shell('settings','put','secure','accessibility_enabled','0')
    home()
    time.sleep(1.1)
def verify_lab():
    verify_device()
    assert enabled() in ('null','',access)
    package=shell('dumpsys','package',lab)
    assert 'DEBUGGABLE' in package
    assert all(read()['auto'][k] for k in ['enabled','access','details','aliOcr'])
    assert [r['cents'] for r in read()['records']]==[3708,4280,1380,4020,888,3670]
    assert counts()==(6,6)
    return package
def view(n):
    home();time.sleep(.7)
    fixture(n,ali,'XRiverActivity')
def no_page(n):
    view(n)
    time.sleep(3.3)
    assert not has() and not has('识别此账单') and counts()==(6,6)
    print('PASS no write or popup',n,flush=True)
def click_save():
    view(59)
    window(wait=9)
    snapshot('118-ali-confirm')
    assert counts()==(6,6)
    close(True)
    wait_count(7)
    state=read()
    bill,source=state['records'][-1],state['inbox'][-1]
    for row in (bill,source):
        assert row['cents']==3370 and row['merchant']=='山间超市'
        assert row['type']=='out' and row['date']=='2026-12-20' and row['time']=='14:39'
        assert row['app']=='ali'
    assert source['record']==bill['id'] and bill['autoId']==source['id']
    view(59);time.sleep(3.8)
    assert not has() and not has('识别此账单') and counts()==(7,7)
    print('PASS one explicit save and reopening the same order did not duplicate it',flush=True)

before=out/'alipay-117-before.json'
report=out/'alipay-118-after.json'
pkg=verify_lab()
if 'versionName=1.1.7' in pkg:
    fixtureApk=base/'app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk'
    assert 'Success' in command('install','-r','-t',fixtureApk,timeout=90)
    assert 'XRiverActivity' in shell('dumpsys','package',ali) or 'XRiverActivity' in shell('cmd','package','resolve-activity','-n',ali+'/'+app+'.XRiverActivity')
    try:
        switch(True)
        no_page(59)
        snapshot('117-ali-silent')
        before.write_text(json.dumps(dict(version='1.1.7',opened=False,records=6,fixture=hashlib.sha256(fixtureApk.read_bytes()).hexdigest())),'utf8')
    finally:switch(False)
    assert 'Success' in command('install','-r','-t',apk,timeout=90)
assert 'versionName=1.1.8' in verify_lab()
old=json.loads(before.read_text('utf8'))
try:
    switch(True)
    for case in (60,61,62):no_page(case)
    view(59)
    window(wait=9)
    snapshot('118-ali-preview')
    assert counts()==(6,6)
    close()
    time.sleep(.9)
    assert counts()==(6,6) and not has()
    print('PASS cancel without writing',flush=True)
    click_save()
finally:switch(False)
assert enabled() in ('null','')
report.write_text(json.dumps(dict(version='1.1.8',labDigest=hashlib.sha256(apk.read_bytes()).hexdigest(),old=old,
    blocked=[60,61,62],cancelled=6,saved=7,cents=3370,reopened=7),indent=2),'utf8')
