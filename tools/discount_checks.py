"""Single discount breakdown with a labelled date split across controls, only on Qingsui36."""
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
assert enabled() in ('null','')
assert 'DEBUGGABLE' in shell('dumpsys','package',lab)
assert counts()==(8,8)
assert [r['cents'] for r in read()['records']]==[3708,4280,1380,4020,888,3670,3370,126378]
fixtureApk=base/'app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk'
assert 'Success' in command('install','-r','-t',fixtureApk,timeout=90)
def page(n):
    home()
    time.sleep(.7)
    fixture(n,ali,'XRiverActivity')
def silence(n):
    page(n)
    time.sleep(3.2)
    assert not has() and not has('识别此账单') and counts()==(8,8),n
    print('PASS silent',n,flush=True)
if 'versionName=1.1.10' in shell('dumpsys','package',lab):
    try:
        switch(True)
        silence(73)
        snapshot('1110-discount-blocked')
    finally:switch(False)
if '--before' in sys.argv:sys.exit(0)
assert 'Success' in command('install','-r','-t',apk,timeout=90)
assert 'versionName=1.1.11' in shell('dumpsys','package',lab)
try:
    switch(True)
    for n in [75,76,77]:silence(n)
    page(79)
    window(True,'识别此账单',wait=8)
    assert not has()
    snapshot('1111-action')
    shell('input','tap',655,1070)
    window(wait=9)
    snapshot('1111-case-79')
    close()
    assert counts()==(8,8)
    print('PASS explicit action',flush=True)
    for n in [69,71,72,73,74,78]:
        page(n)
        window(wait=9)
        snapshot('1111-case-'+str(n))
        close()
        time.sleep(.9)
        assert not has() and counts()==(8,8)
        print('PASS preview and cancel',n,flush=True)
    page(74)
    window(wait=9)
    shell('input','tap',613,854)
    time.sleep(.9)
    snapshot('1111-price-selected')
    assert counts()==(8,8)
    close()
    page(73)
    window(wait=9)
    assert counts()==(8,8)
    close(True)
    wait_count(9)
    state=read()
    bill,source=state['records'][-1],state['inbox'][-1]
    for row in (bill,source):
        assert row['cents']==5875 and row['discount']==425
        assert row['date']=='2026-12-18' and row['time']=='14:12'
        assert row['merchant']=='湖畔书店' and row['note']=='图书'
        assert row['type']=='out' and row['app']=='ali'
    assert bill['autoId']==source['id'] and source['record']==bill['id']
    assert 'DEMO88991122' not in json.dumps(bill)
    for n in [73,74]:
        page(n)
        time.sleep(3.2)
        assert not has() and not has('识别此账单') and counts()==(9,9)
    print('PASS save, reopen, and same order with ambiguous figures',flush=True)
finally:switch(False)
assert enabled() in ('null','')

(out/'discount-1111.json').write_text(json.dumps(dict(version='1.1.11',cancelled=8,saved=9,
    reopened=9,price=5875,discount=425,blocked=[75,76,77],manual=79,lab=hashlib.sha256(apk.read_bytes()).hexdigest()),indent=2),'utf8')
