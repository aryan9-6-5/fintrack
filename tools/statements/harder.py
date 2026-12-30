# Harder people: a daily breakfast at one price, irregular rent days, refunds, flights, a year or a single month.
import everyday as gen,random,datetime as D,json,os,sys,calendar
R0=random.Random
def build(seed,kind):
    R=R0(seed*7+len(kind)); ev=[]
    months={'one_month':1,'year':12}.get(kind,6)
    ms=[(2026,m) for m in range(13-months,13)]
    def add(d,n,a,out=True,mode='UPI',label=None): ev.append(dict(d=d,n=n[0],v=n[1],a=round(a,2),out=out,mode=mode,label=label))
    dt=lambda ym,d:D.date(ym[0],ym[1],min(d,calendar.monthrange(*ym)[1]))
    tiffin=('AMMA TIFFINS','ammatiffins'); fuel=('BHARATH FUEL STATION','bharathfuel'); med=('CAREPLUS PHARMACY','careplus'); air=('SKYLARK AIRLINES','skylark'); ins=('SURAKSHA LIFE INSURANCE','suraksha'); fam=('LATHA DEVI','lathad'); gold=('SRI BALAJI JEWELLERS','balajijewel'); hostel=('SUNRISE HOSTEL','sunrisehostel'); recharge=('TELNOVA PREPAID','telnova'); mart=('DAILYNEEDS MART','dailyneeds')
    for i,ym in enumerate(ms):
        add(dt(ym,1),('MAPLE SOFTWARE PVT LTD','maple'),62000,False,'NEFT')
        add(dt(ym,R.randrange(1,9)),hostel,7500+(500 if i>=3 else 0),label='PRICE_RISE' if i==3 else None)
        for d in range(1,27):
            if R.random()<.75: add(dt(ym,d),tiffin,R.choice([60,60,60,85]))
        for _ in range(3): add(dt(ym,R.randrange(1,28)),fuel,R.choice([200,300,500,500,1000]),mode='CARD')
        for _ in range(R.randrange(1,4)): add(dt(ym,R.randrange(1,28)),med,round(R.lognormvariate(5.6,.9)))
        for _ in range(R.randrange(4,9)): add(dt(ym,R.randrange(1,28)),mart,round(R.lognormvariate(5.8,.8)))
        add(dt(ym,3),fam,R.choice([5000,5000,8000]))
        if i%3==0: add(dt(ym,14),recharge,859)
    if kind!='one_month':
        ym=R.choice(ms[2:]); add(dt(ym,20),air,R.randrange(4500,9000),mode='CARD'); add(dt(ym,20),air,R.randrange(4500,9000),mode='CARD')
        add(dt(ms[1],9),ins,18450,mode='ACH',label='legit-large'); add(dt(ms[-1],8),gold,R.randrange(30000,60000),mode='CARD',label='NEW_AND_LARGE')
    ym=ms[-1]; d=dt(ym,R.randrange(5,20)); a=R.randrange(700,1500); add(d,mart,a); add(d+D.timedelta(1),mart,a,label='DOUBLE_CHARGE')
    ym=ms[0]; d=dt(ym,R.randrange(5,15)); add(d,med,777); add(d,med,777,label='refunded-double'); add(d+D.timedelta(4),med,777,False,label='refund')
    add(dt(ms[-1],22),tiffin,1850,label='UNUSUAL_AMOUNT')
    ev.sort(key=lambda e:e['d']); return ev,R
if __name__=='__main__':
    os.makedirs(sys.argv[3],exist_ok=True)
    for s in range(int(sys.argv[1]),int(sys.argv[2])):
        for kind in ('six','year','one_month'):
            for b in gen.BANKS:
                ev,R=build(s,kind); t,ev=gen.render(b,ev,R)
                if s%2 and b in('axis','kotak','card'): # newest first
                    L=t.split('\n'); 
                    h=next(i for i,l in enumerate(L) if l.startswith(('Tran Date','Sl. No.','Date,Trans'))); n=len(ev); L[h+1:h+1+n]=L[h+1:h+1+n][::-1]; t='\n'.join(L); ev=ev[::-1]
                f=sys.argv[3]+f'/{b}-{kind}{s}'; open(f+'.csv','w').write(t); json.dump([{**e,'d':str(e['d'])} for e in ev],open(f+'.json','w'))
