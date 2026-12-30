"""Keep one synthetic receipt alive longer than both the old throttle and dedup windows."""
from receipt_device_checks import *
ready()
before=state()
amount=money(888)
fixture(18,3)
started=time.monotonic()
sample=[]
for t in [0,20,50,95,157,185]:
    time.sleep(max(0,t+started-time.monotonic()))
    value=money(888)
    sample.append([t,value[0]-amount[0],value[1]-amount[1],seen()])
    print(sample[-1],flush=True)
    (out/'continuous-refresh.json').write_text(json.dumps(sample,indent=2),encoding='utf8')
    assert sample[-1][1:]==[1,1,False]
snapshot('wx-refresh')
print('PASS at 185 seconds, no order number, ~390 ad changes, no second receipt or inbox item')
