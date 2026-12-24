import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR=48000; DUR=20.0; N=int(SR*DUR); BPM=120; B=60/BPM
rng=np.random.default_rng(3)
def T(n): return np.arange(n)/SR
def mtof(m): return 440*2**((m-69)/12)
def lp(x,f,o=2): return sosfilt(butter(o,f,'low',fs=SR,output='sos'),x)
def hp(x,f,o=2): return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x)
def bp(x,lo,hi): return sosfilt(butter(2,[lo,hi],'band',fs=SR,output='sos'),x)
def env(n,a,d,s=0.0,r=0.0):
    e=np.ones(n)*s; ai=int(a*SR); di=int(d*SR)
    e[:ai]=np.linspace(0,1,ai) if ai else e[:ai]
    if di: e[ai:ai+di]=np.linspace(1,s,len(e[ai:ai+di]))
    return e
def add(buf,x,t,g=1.0):
    i=int(t*SR); j=min(N,i+len(x)); 
    if i<N: buf[i:j]+=x[:j-i]*g
# stereo buses
L=lambda: np.zeros(N)
drums=L(); bass=L(); chordsL=L(); chordsR=L(); sfx=L(); sfxR=L(); send=L()
# progression F  Am  Dm  Bb (2s each)
prog=[[53,57,60,65],[57,60,64,69],[50,57,62,65],[46,53,58,62]]
roots=[41,45,38,46-12+12]
roots=[41,45,38,34]
# sidechain envelope from kicks
kick_times=[i*B for i in range(int(DUR/B)) if i*B<19.0]
duck=np.ones(N)
for kt in kick_times:
    i=int(kt*SR); n=int(0.32*SR); d=1-0.75*np.exp(-T(n)/0.07)*(1)
    duck[i:i+n]=np.minimum(duck[i:i+n],d[:len(duck[i:i+n])])
# chords: detuned saws
t=T(N)
def saw(f,ph=0): return 2*((t*f+ph)%1)-1
for bar in range(10):
    t0=bar*2.0; ch=prog[bar%4]
    n=int(2.0*SR)
    for k,m in enumerate(ch):
        for dt,pan in [(-0.12,0.2),(0.0,0.5),(0.11,0.8)]:
            f=mtof(m+dt); tt=T(n); ph=rng.random()
            x=2*((tt*f+ph)%1)-1
            e=env(n,0.01,0.3,0.75)*np.minimum(1,(n-np.arange(n))/(0.04*SR))
            x=x*e*0.05
            add(chordsL,x*(1-pan),t0); add(chordsR,x*pan,t0)
# chord filter: opening cutoff over intro, full from 2.5
def filt_sweep(x):
    out=np.zeros_like(x); seg=int(0.05*SR)
    for i in range(0,N,seg):
        tt=i/SR
        if tt<2.5: fc=600+3400*(tt/2.5)**2
        elif tt<16.5: fc=4200
        else: fc=5200
        out[i:i+seg]=x[i:i+seg]
    return out
chordsL=lp(chordsL,4200);chordsR=lp(chordsR,4200)
introF=np.clip(0.35+0.65*(t/2.5),0,1)
chordsL*=duck*introF; chordsR*=duck*introF
# plucky arp on top (16ths) from 2.5 to 16.5, pentatonic-ish chord tones
arp=L()
for i in range(int(2.5/(B/4)),int(16.5/(B/4))):
    tt=i*B/4; ch=prog[int(tt//2)%4]; m=ch[[0,2,1,3,2,1,3,0][i%8]]+12
    n=int(0.18*SR); x=np.sin(2*np.pi*mtof(m)*T(n))+0.3*np.sin(4*np.pi*mtof(m)*T(n))
    x*=np.exp(-T(n)/0.05)*0.06
    add(arp,x,tt)
# bass: root eighths offbeat-ish
for i in range(int(DUR/(B/2))):
    tt=i*B/2
    if tt>=19.0: break
    if i%2==0 and tt>=2.5 and tt<16.5: continue  # offbeat pumping
    r=roots[int(tt//2)%4]; n=int(0.24*SR); tb=T(n)
    x=np.sin(2*np.pi*mtof(r)*tb)+0.25*np.sin(2*np.pi*mtof(r+12)*tb)
    x=np.tanh(1.5*x)*env(n,0.004,0.22,0.3)*0.22
    if tt<2.5: x*=0.6
    add(bass,x,tt)
bass=lp(bass,900)
# kick
for kt in kick_times:
    n=int(0.35*SR); tk=T(n)
    f=45+110*np.exp(-tk/0.03); ph=2*np.pi*np.cumsum(f)/SR
    x=np.sin(ph)*np.exp(-tk/0.12)*0.55
    x[:int(0.002*SR)]*=np.linspace(0,1,int(0.002*SR))
    add(drums,x,kt, 0.75 if kt<2.5 else 1.0)
# clap on 2 & 4 from 2.5
for i in range(int(DUR/B)):
    tt=i*B
    if i%2==1 and 2.5<=tt<16.5:
        n=int(0.2*SR); x=bp(rng.standard_normal(n),900,5000)*np.exp(-T(n)/0.045)*0.2
        add(drums,x,tt); add(send,x*0.5,tt)
# hats 8th offbeats + soft 16ths
for i in range(int(DUR/(B/4))):
    tt=i*B/4
    if tt<2.5 or tt>=16.5: 
        if not (tt<2.5 and i%2==1): continue
    n=int(0.05*SR); g=0.06 if i%4==2 else 0.025
    x=hp(rng.standard_normal(n),8000)*np.exp(-T(n)/0.012)*g
    add(drums,x,tt)
# SFX ------------------------------------------------
def whoosh(t_end,dur=0.45,g=0.16):
    n=int(dur*SR); x=rng.standard_normal(n); out=np.zeros(n); seg=int(0.01*SR)
    for i in range(0,n,seg):
        p=i/n; fc=400+5000*p**2
        out[i:i+seg]=x[i:i+seg]
    x=bp(x,500,6000)*(np.linspace(0,1,n)**2)*g
    x*=np.minimum(1,(n-np.arange(n))/(0.03*SR))
    add(sfx,x,t_end-dur); add(send,x*0.6,t_end-dur)
for c in [2.5,5.0,8.5,11.5,14.5]: whoosh(c)
def bell(tt,m,g=0.12,dec=0.5):
    n=int(1.2*SR); tb=T(n); f=mtof(m)
    x=(np.sin(2*np.pi*f*tb)+0.4*np.sin(2*np.pi*2.0*f*tb)*np.exp(-tb/0.15)+0.15*np.sin(2*np.pi*3.01*f*tb)*np.exp(-tb/0.08))*np.exp(-tb/dec)*g
    x[:96]*=np.linspace(0,1,96)
    add(sfx,x,tt); add(send,x*0.8,tt)
# typing clicks (soft, in background)
for k in range(6):
    tt=5.0+0.45+k*0.09
    n=int(0.03*SR); x=bp(rng.standard_normal(n),2000,7000)*np.exp(-T(n)/0.006)*0.05
    add(sfx,x,tt)
# results pop
bell(5.0+1.05,77,0.05,0.3); bell(5.0+1.12,81,0.04,0.3)
# copy click + "copied" chime (F major)
n=int(0.02*SR); add(sfx,bp(rng.standard_normal(n),1500,6000)*np.exp(-T(n)/0.004)*0.12,5.0+1.98)
bell(5.0+2.06,84,0.09); bell(5.0+2.12,89,0.07)
# words pops: soft low ticks on headline in
# toggle tick
add(sfx,bp(rng.standard_normal(n),1500,6000)*np.exp(-T(n)/0.004)*0.1,8.5+1.55); bell(8.5+1.6,81,0.05,0.35)
# tile flips: arpeggio up F pentatonic
pent=[65,67,69,72,74,77,79,81]
for k in range(8):
    bell(14.5+0.05+k*0.05,pent[k],0.035,0.25)
# riser into outro
n=int(1.6*SR); tr=T(n); x=bp(rng.standard_normal(n),1000,9000)*(tr/1.6)**3*0.14
add(sfx,x,16.5-1.6); add(send,x*0.5,16.5-1.6)
# outro impact: big F chord swell + sub hit + reverb tail
n=int(3.5*SR); to=T(n)
for m in [41,53,57,60,65,69,72]:
    for dt in (-0.1,0.1):
        x=np.sin(2*np.pi*mtof(m+dt)*to)*0.6+0.4*(2*((to*mtof(m+dt))%1)-1)
        x=x*np.exp(-to/1.6)*0.045
        add(chordsL if dt<0 else chordsR,lp(x,3500),16.5); add(send,lp(x,3500)*0.5,16.5)
nk=int(0.8*SR); tk=T(nk); x=np.sin(2*np.pi*np.cumsum(38+80*np.exp(-tk/0.05))/SR)*np.exp(-tk/0.4)*0.6
add(drums,x,16.5)
bell(16.62,77,0.06,0.9); bell(16.62,84,0.05,0.9)
# reverb
ir_n=int(1.8*SR); ir=rng.standard_normal(ir_n)*np.exp(-T(ir_n)/0.45); ir=lp(ir,6000); ir/=np.sqrt((ir**2).sum())
wet=fftconvolve(send+ (chordsL+chordsR)*0.15 + arp*0.5, ir)[:N]*0.5
mixL=drums+bass+chordsL+arp*0.7+sfx*0.9+wet
mixR=drums+bass+chordsR+arp*0.7+sfx*0.9+np.roll(wet,int(0.013*SR))
mix=np.stack([mixL,mixR],1)
# fades
fo=np.clip((DUR-t)/1.2,0,1)[:,None]; fi=np.clip(t/0.02,0,1)[:,None]
mix*=fo*fi
mix=np.tanh(mix*1.4)/np.tanh(1.4)
mix/=np.abs(mix).max()/0.89
wavfile.write('music.wav',SR,(mix*32767).astype(np.int16))
print('ok')
