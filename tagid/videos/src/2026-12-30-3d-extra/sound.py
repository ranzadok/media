import numpy as np
from scipy.signal import butter,sosfilt
from scipy.io import wavfile
sr=48000;N=int(16*sr);L=np.zeros(N);Rr=np.zeros(N);rg=np.random.default_rng(11)
def add(t,x,g=1,pan=0):
  i=int(t*sr)
  if i<0: x=x[-i:];i=0
  n=min(len(x),N-i)
  if n>0: L[i:i+n]+=x[:n]*g*(1-max(0,pan));Rr[i:i+n]+=x[:n]*g*(1+min(0,pan))
tt=lambda d:np.arange(int(d*sr))/sr
def f(x,lo=None,hi=None):
  s=butter(2,[lo,hi] if lo and hi else (lo or hi),'bandpass' if lo and hi else('highpass' if lo else 'lowpass'),fs=sr,output='sos');return sosfilt(s,x)
def kick(d=.45,a=1): t=tt(d);return a*np.sin(2*np.pi*(46*t+16*(1-np.exp(-28*t))))*np.exp(-7*t)
def boom(d=2): t=tt(d);return np.tanh(2*np.sin(2*np.pi*(36*t+24*(1-np.exp(-14*t))))*np.exp(-2.2*t))
def noise(d,k): return rg.standard_normal(int(d*sr))*np.exp(-k*tt(d))
def hat(): return f(noise(.07,60),lo=8000)
def clap(): return f(noise(.22,18),900,5000)
def pluck(fr,d=.5,k=7): t=tt(d);return sum(np.sin(2*np.pi*fr*h*t)/h**1.6 for h in(1,2,3,4))*np.exp(-k*t)
def ding(fr): t=tt(1.2);return (np.sin(2*np.pi*fr*t)+.4*np.sin(2*np.pi*fr*2.01*t))*np.exp(-4*t)
def whoosh(d):
  n=rg.standard_normal(int(d*sr));k=np.linspace(0,1,len(n));return (f(n,300,1400)*(1-k)+f(n,1400,6500)*k)*np.sin(np.pi*k**1.6)**2
# roller swish under the first shot
for i in range(4): add(.1+i*.62,f(noise(.5,3),200,1500)*np.sin(np.pi*np.linspace(0,1,int(.5*sr))),.18)
add(2.1,whoosh(.45),.5);add(2.55,boom(1.3),.85)
add(4.2,whoosh(.45),.5);add(4.6,boom(1.4),.9)
add(5.9,ding(880),.25);add(7.6,ding(1046.5),.3);add(7.75,ding(1318.5),.25)
add(10.3,whoosh(.35),.5);add(10.6,boom(1.2),.8);add(12.6,boom(1.6),.7)
b=60/116
def bar(t0,t1,full):
  T=t0;k=0;bass=[55,65.4,49,58.3];lead=[440,523.3,659.3,587.3,523.3,659.3,784,659.3]
  while T<t1-.05:
    add(T,kick(),.8 if full else .5);add(T+b/2,hat(),.18,.3)
    if full: add(T+3*b/4,hat(),.1,-.4)
    if k%2 and full: add(T,clap(),.3)
    fr=bass[(k//4)%4];t=tt(b*.42);z=f(np.tanh(2.2*(np.sin(2*np.pi*fr*t)+.5*np.sign(np.sin(2*np.pi*fr*t))))*np.exp(-3*t),hi=700);add(T+b/2,z,.35 if full else .22)
    if full:
      for q in range(2): add(T+q*b/2,pluck(lead[(k*2+q)%8]),.08,.5*(-1)**q)
    T+=b;k+=1
bar(0,4.6,False);bar(4.6,12.6,True);bar(12.6,15.2,False)
m=np.stack([L,Rr],1);fade=np.ones(N);fade[-int(.8*sr):]=np.linspace(1,0,int(.8*sr));m*=fade[:,None]
m=m/np.max(np.abs(m))*.89;wavfile.write('hf/assets/mix.wav',sr,(m*32767).astype(np.int16))
