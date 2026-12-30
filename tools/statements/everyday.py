import random,datetime as D,csv,io,json,sys,os,calendar
# events: date,name,vpa,amount,out?,mode,label
NAMES={'food':[('QUICKBITE FOODS','quickbite'),('SPICE ROUTE KITCHEN','spiceroute'),('CHAI POINT CORNER','chaicorner')],
 'groc':[('GREENLEAF SUPERMARKET','greenleaf'),('SRI LAKSHMI KIRANA','lakshmikirana')],'ride':[('GOCAB RIDES','gocab'),('CITY METRO','citymetro')],
 'shop':[('URBAN BAZAAR','urbanbazaar'),('NOVACORE GADGETS','novacore'),('TRENDLOOM FASHION','trendloom')],
 'subs':[('STREAMLY','streamly'),('TUNEBOX','tunebox'),('CLOUDNEST STORAGE','cloudnest')],'friend':[('RAVI KUMAR','ravik'),('SNEHA REDDY','snehar'),('MOHAMMED ARIF','arifm')]}
def build(seed,months=5):
    R=random.Random(seed); ev=[]
    y,m=2026,8 if months==5 else 1
    ms=[(2026,m+i) for i in range(months)]
    def add(d,n,a,out=True,mode='UPI',label=None): ev.append(dict(d=d,n=n[0],v=n[1],a=round(a,2),out=out,mode=mode,label=label))
    dt=lambda ym,d:D.date(ym[0],ym[1],min(d,calendar.monthrange(*ym)[1]))
    wk=lambda d:d+D.timedelta(days={5:2,6:1}.get(d.weekday(),0)) # next working day
    rent=R.choice([9000,14000,22000]); emi=R.choice([3200,5650,11240])
    rise=R.randrange(3); subs=R.sample(NAMES['subs'],3); prices=[R.choice([119,199,299,499,649]) for _ in subs]
    risem=R.randrange(2,months)
    for i,ym in enumerate(ms):
        add(dt(ym,R.choice([1,1,30]) if i else 1),('MAPLE SOFTWARE PVT LTD','maple'),R.choice([62000]),False,'NEFT')
        add(dt(ym,R.randrange(2,6)),('LAKEVIEW HOMES','lakeview'),rent,mode='UPI')
        add(wk(dt(ym,5)),('HOMEFIRST LOAN EMI','homefirst'),emi,mode='ACH')
        add(wk(dt(ym,10)),('SIP GROWFUND MUTUAL FUND','growfund'),5000,mode='ACH')
        for k,(s,p) in enumerate(zip(subs,prices)):
            up=k==rise and i>=risem
            add(wk(dt(ym,7+k*5)),s,p+(150 if up else 0),mode='ACH' if k else 'CARD',label='PRICE_RISE' if up and i==risem else None)
        add(dt(ym,R.randrange(11,16)),('CITY POWER ELECTRICITY','citypower'),R.randrange(700,2400),mode='BIL')
        for _ in range(R.randrange(7,13)): add(dt(ym,R.randrange(1,29)),R.choice(NAMES['food']),max(20,round(R.lognormvariate(5.5,.45)/5)*5))
        for _ in range(R.randrange(3,6)): add(dt(ym,R.randrange(1,29)),R.choice(NAMES['groc']),round(R.lognormvariate(6.6,.5)),mode=R.choice(['UPI','CARD']))
        for _ in range(R.randrange(4,8)):
            d=dt(ym,R.randrange(1,29)); add(d,NAMES['ride'][1],R.choice([30,45,45]));
            if R.random()<.6: add(d,NAMES['ride'][1],R.choice([30,45,45]))
        for _ in range(R.randrange(1,4)): add(dt(ym,R.randrange(1,29)),NAMES['ride'][0],round(R.lognormvariate(5.4,.4)))
        for _ in range(R.randrange(0,3)): add(dt(ym,R.randrange(1,29)),R.choice(NAMES['friend']),R.choice([100,200,350,500,1000,2500]))
        if R.random()<.7: add(dt(ym,R.randrange(1,29)),('ATM','atm'),R.choice([500,1000,2000]),mode='ATM')
        if R.random()<.6: add(dt(ym,R.randrange(1,29)),NAMES['shop'][2],round(R.lognormvariate(7,.4)),mode='CARD')
    # awkward but fine: split chai same day, failed payment that came back, two cash withdrawals
    ym=R.choice(ms); d=dt(ym,R.randrange(3,26)); n=NAMES['food'][2]; add(d,n,20); add(d,n,20,label='fine-chai')
    ym=R.choice(ms); d=dt(ym,R.randrange(3,26)); add(d,('GOCAB RIDES','gocab'),318); add(d,('GOCAB RIDES','gocab'),318,False,label='refund'); add(d,('GOCAB RIDES','gocab'),318,label='fine-retry')
    ym=R.choice(ms); d=dt(ym,R.randrange(3,26)); add(d,('ATM','atm'),10000,mode='ATM'); add(d,('ATM','atm'),10000,mode='ATM',label='fine-cash')
    # real problems
    ym=R.choice(ms); d=dt(ym,R.randrange(3,26)); a=R.randrange(600,4000); add(d,NAMES['shop'][0],a,mode='CARD'); add(d+D.timedelta(days=R.choice([0,0,1])),NAMES['shop'][0],a,mode='CARD',label='DOUBLE_CHARGE')
    ym=ms[-1]; add(dt(ym,R.randrange(3,26)),NAMES['food'][0],R.randrange(2500,5000),label='UNUSUAL_AMOUNT')
    add(dt(ms[R.randrange(1,months)],R.randrange(3,26)),NAMES['shop'][1],R.randrange(28000,60000),mode='CARD',label='NEW_AND_LARGE')
    ev.sort(key=lambda e:e['d']); return ev,R
def narr(bank,e,R):
    ref=R.randrange(10**11,10**12); n,v=e['n'],e['v']; m=e['mode']; dr='DR' if e['out'] else 'CR'
    psp=R.choice(['ybl','okaxis','paytm','ibl']); bk=R.choice(['YESB','UTIB','HDFC','SBIN'])
    if m=='ATM': return {'hdfc':f'ATW-416021XXXXXX1234-S1ANHY{R.randrange(99)}-HYDERABAD','sbi':f'ATM WDL-ATM CASH {ref%9999} MADHAPUR HYDERABAD','icici':f'ATM/S1CN{ref%9999}/CASH WDL/{e["d"]:%d-%m-%y}','axis':f'ATM-CASH/MADHAPUR/{ref%9999}','kotak':f'ATL/{ref%999999}/CASH WITHDRAWAL','card':'CASH ADVANCE ATM'}[bank]
    if bank=='hdfc': return {'UPI':f'UPI-{n}-{v}@{psp}-{bk}0000{ref%999}-{ref}-UPI','CARD':f'POS 416021XXXXXX1234 {n}','ACH':f'ACH D- {n}-{ref%10**9}','NEFT':f'NEFT CR-{bk}0000001-{n}-ARYAN-{bk}N{ref}','BIL':f'IB BILLPAY DR-HGA4K-{n}{ref%99999}'}[m]
    if bank=='sbi': return {'UPI':f'{"TO" if e["out"] else "BY"} TRANSFER-UPI/{dr}/{ref}/{n[:8].strip()}/{bk}/{v}@{psp[:4]}/Paym--','CARD':f'OTHPOS{ref} {n} HYDERABAD--','ACH':f'DEBIT-ACHDr {bk}0000{ref%9999} {n}--','NEFT':f'BY TRANSFER-NEFT*{bk}0000001*{bk}N{ref}*{n}--','BIL':f'TO TRANSFER-INB {n} BillDesk{ref%99999}--'}[m]
    if bank=='icici': return {'UPI':f'UPI/{ref}/Payment from Ph/{v}@{psp}/{R.choice(["Yes Bank Ltd","AXIS BANK","HDFC BANK LTD"])}/ICI{ref:x}','CARD':f'VPS/{n}/{ref}/HYDERABAD','ACH':f'ACH/{n}/ICIC{ref}/{ref%9999}','NEFT':f'NEFT-{bk}N{ref}-{n}-0001-ARYAN','BIL':f'BIL/ONL/{ref}/{n}/{ref%99999}'}[m]
    if bank=='axis': return {'UPI':f'UPI/{"P2A" if v in("ravik","snehar","arifm") else "P2M"}/{ref}/{n}/{R.choice(["Payment","UPI","Sent u"])}/{R.choice(["YES BANK LTD","HDFC BANK"])}','CARD':f'ECOM PUR/{n}/HYDERABAD/{e["d"]:%d%m%y}/14:22/416021******1234','ACH':f'ACH-DR-{n}-{ref}','NEFT':f'NEFT/{bk}N{ref}/{n}/{bk}','BIL':f'BRN-PYMT-CARD/{n}/{ref}'}[m]
    if bank=='kotak': return {'UPI':f'UPI/{n}/{ref}/UPI','CARD':f'PCD/1234/{n}/HYDERABAD{e["d"]:%d%m%y}/14:22','ACH':f'NACH-MUT-DR-{n}-{ref}','NEFT':f'NEFT {bk}N{ref} {n}','BIL':f'BP/{n}/{ref}'}[m]
    return f'{n} {R.choice(["HYDERABAD","BANGALORE","MUMBAI"])} IN' if m!='ACH' else f'{n} {ref%10**8} MUMBAI IN'
def inr(x):
    s=f'{x:.2f}'; i,f=s.split('.'); 
    if len(i)>3:
        h,t=i[:-3],i[-3:]; p=[]
        while len(h)>2: p.insert(0,h[-2:]); h=h[:-2]
        i=','.join(([h] if h else [])+p+[t])
    return i+'.'+f
def render(bank,ev,R):
    o=io.StringIO(); w=csv.writer(o,delimiter='\t' if bank=='sbi' else ',',lineterminator='\n'); bal=90000; no=0
    if bank=='card': ev=[e for e in ev if e['n']!='MAPLE SOFTWARE PVT LTD']
    if bank=='hdfc': o.write('\n'); w.writerow(['  Date     ','Narration','Value Dat','Debit Amount       ','Credit Amount      ','Chq/Ref Number   ','Closing Balance'])
    if bank=='sbi':
        for a,b in [('Account Name','Mr. TEST PERSON'),('Address','PLOT 1, SOME ROAD'),('Date','28 Dec 2026'),('Account Number','_00000012345'),('Balance on 1 Aug 2026','90,000.00')]: o.write(f'{a}\t:{b}\n')
        o.write('\nTxn Date\tValue Date\tDescription\tRef No./Cheque No.\t        Debit\tCredit\tBalance\n')
    if bank=='icici':
        o.write(',,,,,,,\n,DETAILED STATEMENT,,,,,,\n,Transactions List -  - TEST PERSON,,,,,,\n'); w.writerow(['S No.','Value Date','Transaction Date','Cheque Number','Transaction Remarks','Withdrawal Amount (INR )','Deposit Amount (INR )','Balance (INR )'])
    if bank=='axis': o.write('Name :- TEST PERSON\nStatement of Account No - 0000 for the period (From : 01-08-2026 To : 28-12-2026)\n\n'); w.writerow(['Tran Date','CHQNO','PARTICULARS','DR','CR','BAL','SOL'])
    if bank=='kotak': o.write('Account Statement,,,,,,,,\n'); w.writerow(['Sl. No.','Transaction Date','Value Date','Description','Chq / Ref No.','Amount','Dr / Cr','Balance','Dr / Cr'])
    if bank=='card': o.write('Card Number: XXXX XXXX XXXX 1234\n'); w.writerow(['Date','Transaction Details','Amount (in Rs.)'])
    for e in ev:
        no+=1; bal+=(-1 if e['out'] else 1)*e['a']; t=narr(bank,e,R); d=e['d']; a=e['a']; e['text']=t
        if bank=='hdfc': w.writerow([f' {d:%d/%m/%y} ',t+'      ',f'{d:%d/%m/%y} ',f'{a if e["out"] else 0:.2f}'.rjust(14),f'{0 if e["out"] else a:.2f}'.rjust(14),f'0000{R.randrange(10**11)}',f'{bal:.2f}'])
        if bank=='sbi': w.writerow([f'{d.day} {d:%b %Y}']*2+[t,'',inr(a) if e['out'] else ' ',' ' if e['out'] else inr(a),inr(bal)])
        if bank=='icici': w.writerow([no,f'{d:%d/%m/%Y}',f'{d:%d/%m/%Y}','-',t,f'{a if e["out"] else 0:.1f}',f'{0 if e["out"] else a:.1f}',f'{bal:.2f}'])
        if bank=='axis': w.writerow([f'{d:%d-%m-%Y}','-',t,f'{a:.2f}' if e['out'] else ' ',' ' if e['out'] else f'{a:.2f}',f'{bal:.2f}','1234'])
        if bank=='kotak': w.writerow([no,f'{d:%d-%m-%Y}',f'{d:%d-%m-%Y}',t,f'UPI-{R.randrange(10**11)}',inr(a),'DR' if e['out'] else 'CR',inr(bal),'CR'])
        if bank=='card': w.writerow([f'{d:%d/%m/%Y}',t,inr(a)+(' Dr' if e['out'] else ' Cr')])
    if bank=='hdfc': o.write('\n')
    if bank=='sbi': o.write('\n**This is a computer generated statement and does not require a signature\n')
    if bank=='icici': o.write(',,,,,,,\n,"Legends Used in Account Statement",,,,,,\n')
    if bank=='axis': o.write('\nUnless the constituent notifies the bank immediately,,,,,,\n')
    if bank=='kotak': o.write(',,,,,,,,\nOpening balance,"90,000.00",,,,,,,\nClosing balance,"1,234.00",,,,,,,\n')
    return o.getvalue(),ev
BANKS=['hdfc','sbi','icici','axis','kotak','card']
if __name__=='__main__':
    out,lo,hi=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); os.makedirs(out,exist_ok=True)
    for s in range(lo,hi):
        for b in BANKS:
            ev,R=build(s); t,ev=render(b,ev,R); open(f'{out}/{b}-{s}.csv','w').write(t); json.dump([{**e,'d':str(e['d'])} for e in ev],open(f'{out}/{b}-{s}.json','w'))
