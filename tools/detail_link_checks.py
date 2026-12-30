"""Reproduce the 1.1.6 false list flag and exercise 1.1.7 on synthetic images, Qingsui36 only."""
from receipt_sequence_checks import *

verify_device()
key='enabled_accessibility_services'
def service():return shell('settings','get','secure',key)
def grade():
    verify_device()
    assert service() in ('null','',access)
    info=shell('dumpsys','package',lab)
    assert 'DEBUGGABLE' in info and all(read()['auto'][k] for k in ('access','wxOcr','details','enabled'))
    assert [r['cents'] for r in read()['records']]==[3708,4280,1380,4020,888]
    assert counts()==(5,5)
    return info
def enable():
    grade()
    shell('settings','put','secure',key,access)
    shell('settings','put','secure','accessibility_enabled','1')
    time.sleep(1.5)
    assert service()==access
def disable():
    verify_device()
    if service()==access:
        shell('settings','delete','secure',key)
        shell('settings','put','secure','accessibility_enabled','0')
    home()
    time.sleep(.6)
def stages():
    pid=shell('pidof',lab)
    assert pid.isdigit()
    return shell('logcat','-d','-v','raw','--pid',pid,'-s','QingsuiCheck:I').splitlines()
def test_page(case,name,expect,save=False):
    home()
    time.sleep(.6)
    start=stages()
    fixture(case,wx,'MMWebViewUI')
    window(True,'识别此账单')
    assert not has() and counts()==(5,5)
    snapshot('117-'+name+'-source')
    shell('input','tap',655,1070)
    window(wait=11)
    snapshot('117-'+name+'-review')
    report=stages()[len(start):]
    print(name,report,flush=True)
    assert all(v in report for v in expect)
    assert report.count('image_requested')==1 and report.count('review_shown')==1
    assert 'review_ready' in report and counts()==(5,5)
    close(save)
    time.sleep(1)
    assert not has() and not has('识别此账单')
    if not save:assert counts()==(5,5)
    return report

initial=grade()
evidence=out/'link-before-116.json'
wxapk=base/'app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk'
if 'versionName=1.1.6' in initial:
    assert 'Success' in command('install','-t','-r',wxapk,timeout=90)
    assert 'versionName=1.1.7' in shell('dumpsys','package',wx) or shell('pm','path',wx)
    try:
        enable()
        old=test_page(55,'before',['fields_excluded'])
        evidence.write_text(json.dumps(old),'utf8')
    finally:disable()
    assert 'Success' in command('install','-t','-r',apk,timeout=90)
assert 'versionName=1.1.7' in grade()
results={'before':json.loads(evidence.read_text('utf8')),'labDigest':hashlib.sha256(apk.read_bytes()).hexdigest()}
try:
    enable()
    for n,code in [(56,'private'),(57,'list'),(58,'state')]:
        results[code]=test_page(n,code,['excluded_'+code,'form_unfilled'])
    results['cancelled']=test_page(55,'cancel',['detail_links','fields_ready','form_filled'])
    results['saved']=test_page(55,'after',['detail_links','fields_ready','form_filled'],True)
    wait_count(6)
    data=read()
    bill,item=data['records'][-1],data['inbox'][-1]
    for row in [bill,item]:
        assert row['cents']==3670 and row['merchant']=='春天超市'
        assert row['date']=='2026-12-20' and row['time']=='14:39'
        assert row['note']=='日用品' and row['type']=='out'
        assert '987.65' not in json.dumps(row)
    assert bill['autoId']==item['id'] and item['record']==bill['id']
    results['cents']=bill['cents']
finally:disable()
assert service() in ('null','')
(out/'detail-link-117.json').write_text(json.dumps(results,indent=2),'utf8')
print('PASS same image before and after, 3 blocked screens, cancelled preview and one correct save')
