import sys, numpy as np, wave
out_path=sys.argv[1]; DUR=float(sys.argv[2]); hits=[float(x) for x in sys.argv[3].split(',')]; calm=[float(x) for x in sys.argv[4].split(',')]; seed=int(sys.argv[5])
rng=np.random.default_rng(seed); SR=44100; n=int(SR*DUR); out=np.zeros(n)
keys=[[[220,261.63,329.63],[174.61,220,261.63],[196,261.63,329.63],[196,246.94,293.66]],
      [[246.94,293.66,369.99],[196,246.94,293.66],[220,277.18,329.63],[185,220,277.18]],
      [[261.63,329.63,392],[220,261.63,329.63],[174.61,220,261.63],[196,246.94,293.66]]]
chords=keys[seed%3]; BPM=[92,100,96][seed%3]; beat=60/BPM
def add(sig,st):
    s=int(st*SR); e=min(n,s+len(sig));
    if e>s: out[s:e]+=sig[:e-s]
bar=beat*4
for i in range(int(DUR/(bar*2))+1):
    ch=chords[i%4]; st=i*bar*2; L=bar*2+0.5; x=np.arange(int(SR*L))/SR
    e=np.minimum(1,x/0.3)*np.minimum(1,(L-x)/0.5)
    add(0.05*e*sum(np.sin(2*np.pi*f*x)+0.3*np.sin(4*np.pi*f*x+0.5) for f in ch),st)
    add(0.10*np.sin(2*np.pi*ch[0]/2*x)*e,st)
for k in range(int(DUR/beat)):
    tb=k*beat; c=calm[0]<tb<calm[1]
    if tb>DUR-0.4: continue
    if k%2==0 and not c:
        x=np.arange(int(SR*0.35))/SR; f=50+90*np.exp(-x*30); add(0.45*np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-x*9),tb)
    if k%2==1 and not c:
        x=np.arange(int(SR*0.2))/SR; add(0.10*rng.standard_normal(len(x))*np.exp(-x*25),tb)
    if not c:
        for h in (0,0.5):
            x=np.arange(int(SR*0.06))/SR; hh=np.diff(rng.standard_normal(len(x)),prepend=0); add(0.035*hh*np.exp(-x*70),tb+h*beat)
mel=[659.25,587.33,523.25,493.88,523.25,440]
for j,st in enumerate(np.arange(calm[0]+0.2,calm[1],beat/2)):
    f=mel[j%6]; x=np.arange(int(SR*0.8))/SR; add(0.06*(np.sin(2*np.pi*f*x)+0.4*np.sin(4*np.pi*f*x))*np.exp(-x*5),st)
for h in hits:
    x=np.arange(int(SR*0.8))/SR; add(0.5*np.sin(2*np.pi*np.cumsum(40+120*np.exp(-x*20))/SR)*np.exp(-x*5),h)
    x=np.arange(int(SR*0.4))/SR; add(0.08*rng.standard_normal(len(x))*np.exp(-x*12)*np.linspace(0,1,len(x))**0.3,max(0,h-0.25))
fade=np.ones(n); m=int(SR*0.6); fade[-m:]=np.linspace(1,0,m); out*=fade
out=out/np.max(np.abs(out))*0.8
w=wave.open(out_path,'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out*32767).astype(np.int16).tobytes()); w.close()
