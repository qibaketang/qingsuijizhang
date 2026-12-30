"""An order with a signed figure, fulfilment and a link, but no payment success label, only on Qingsui36."""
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
for f in [apk,base/'app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk']:
    assert 'Success' in command('install','-r','-t',f,timeout=90)
assert 'versionName=1.1.10' in shell('dumpsys','package',lab)
try:
    switch(True)
    for n in [70,69,71,72]:
        home()
        time.sleep(.8)
        fixture(n,ali,'XRiverActivity')
        if n==70:
            time.sleep(3.5)
            assert not has()
        else:
            window(wait=10)
            snapshot('1110-case-'+str(n))
            close()
        assert counts()==(8,8)
        print('PASS',n,flush=True)
finally:switch(False)
assert enabled() in ('null','')
