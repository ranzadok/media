"""python3 bake2.py OUT.mp4 DIR FIRST LAST OUTFRAMES  -> full-frame, time-stretched with frame blending"""
import cv2,numpy as np,subprocess,sys
o,d,a,b,n=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]);W,H=1080,1920
cache={}
def L(i):
  if i not in cache:
    im=cv2.resize(cv2.imread(f'{d}/{i:03d}.jpg'),(W,H),interpolation=cv2.INTER_LANCZOS4)
    cache[i]=cv2.addWeighted(im,1.35,cv2.GaussianBlur(im,(0,0),2),-.35,0)
  return cache[i]
p=subprocess.Popen(['ffmpeg']+f'-v error -y -f rawvideo -pix_fmt rgb24 -s {W}x{H} -r 30 -i - -vf format=yuv420p -c:v libx264 -crf 14 -preset veryfast -g 15'.split()+[o],stdin=subprocess.PIPE)
for k in range(n):
  x=a+(b-a)*k/max(1,n-1);i=int(x);f=x-i;j=min(b,i+1)
  im=L(i) if f<.02 or j==i else cv2.addWeighted(L(i),1-f,L(j),f,0)
  p.stdin.write(im[:,:,::-1].tobytes())
p.stdin.close();sys.exit(p.wait())
