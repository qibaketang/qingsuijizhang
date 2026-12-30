from ocr_review_checks import *
verify_device()
assert 'DEBUGGABLE' in shell('dumpsys','package',app)
before=state()
assert fields()[:3]==[('18.70',''),('林记早餐店',''),('早餐套餐','')]
tap('确认入账')
time.sleep(.7)
snapshot('115-picked-saved')
result=state()
assert len(result['records'])==len(before['records'])+1 and len(result['inbox'])==len(before['inbox'])+1
for item in [result['records'][-1],result['inbox'][-1]]:
 print({k:item.get(k) for k in ['merchant','cents','note','time','date','source','app','channel','category']})
 assert item['merchant']=='林记早餐店' and item['cents']==1870 and item['time']=='09:36' and item['date']=='2026-11-12'
assert result['inbox'][-1]['record']==result['records'][-1]['id']
(out/'ocr-115-simulated.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf8')
print('PASS explicit picker with verified amount, merchant, date and original time')
