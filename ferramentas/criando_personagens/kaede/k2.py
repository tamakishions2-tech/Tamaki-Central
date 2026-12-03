import numpy as np, json, cv2
from PIL import Image
from scipy import ndimage as nd
o=json.load(open('p2.json'))['kaede']; s=o['s']; p=o['p']
B=np.asarray(Image.open('pecas/kaede_corpo.png').convert('RGBA')).astype(np.float32)
cls=np.load('kcls.npy')
face=(cls==2); lb,n=nd.label(face); face=lb==lb[110,210]; face&=(np.mgrid[:B.shape[0],:B.shape[1]][0]<190)
face=nd.binary_erosion(face,iterations=2)
pele=cv2.GaussianBlur(B[...,:3],(0,0),3)
def celula(ri,ci):
  C=np.asarray(Image.open(f'pecas/kaede_c{ri}{ci}.png').convert('RGBA')).astype(np.float32)
  d=o['des'][f'{ri}{ci}']; C=cv2.resize(C,(round(C.shape[1]*s),round(C.shape[0]*s)),interpolation=cv2.INTER_AREA)
  ox,oy=round(p[0]-d[0]*s),round(p[1]-d[1]*s); A=np.zeros_like(B)
  h,w=C.shape[:2]; y0,x0=max(0,oy),max(0,ox); y1,x1=min(B.shape[0],oy+h),min(B.shape[1],ox+w)
  A[y0:y1,x0:x1]=C[y0-oy:y1-oy,x0-ox:x1-ox]; return A
os.makedirs('kf',exist_ok=True) if False else None
import os; os.makedirs('kf',exist_ok=True)
def hsv(rgb):
  mx=rgb.max(2); mn=rgb.min(2); S=(mx-mn)/np.maximum(mx,1e-6)
  H=np.degrees(np.arctan2(np.sqrt(3)*(rgb[...,1]-rgb[...,2]),2*rgb[...,0]-rgb[...,1]-rgb[...,2]))%360
  return H,S,mx
yy,xx=np.mgrid[:B.shape[0],:B.shape[1]]
dentro=nd.distance_transform_edt(face)
ok=np.where(yy>163,dentro>7,np.where(yy<100,dentro>4,face))
for ri in range(5):
  for ci in range(3):
    F=np.asarray(Image.open(f'kf/f{ri}{ci}.png')).astype(np.float32)
    al=F[...,3]*ok; H,S,V=hsv(F[...,:3]/255)
    vis=al>50; lb,n=nd.label(nd.binary_dilation(vis,iterations=1)&(yy<140),np.ones((3,3)))
    sob=np.zeros_like(vis); olho=np.zeros_like(vis)
    for k in range(1,n+1):
      m=(lb==k)&vis; q=m.sum()
      if q<25: continue
      cy_,cx_=nd.center_of_mass(m)
      verm=(((H>330)|(H<25))&(S>.35)&(V>.2)&(V<.8)&m).sum()/q; preto=((V<.2)&m).sum()/q; verde=((H>60)&(H<180)&(S>.25)&m).sum()/q
      if verm>.55 and preto<.15 and verde<.05: sob|=m
      elif cy_>=99 and abs(cx_-210)<75: olho|=m
    olhopix=(al>50)&(yy>98)&(yy<140)&((V<.2)|((H>60)&(H<180)&(S>.25)))
    ecy=np.where(olhopix)[0].mean() if olhopix.any() else 118
    verm=((H>330)|(H<25))&(S>.35)&(V>.22)&(V<.8)&(al>35)&(abs(xx-210)<75)&(yy>78)
    sob=verm&(yy<ecy-5)
    sob=nd.binary_dilation(sob,iterations=1)&(al>0)
    lbs,ns=nd.label(sob,np.ones((3,3))); szs=nd.sum(sob,lbs,range(1,ns+1)); sob=np.isin(lbs,[i+1 for i,v in enumerate(szs) if v>12])
    olho=(nd.binary_dilation(olho,iterations=1)|olho)&~sob
    lb,n=nd.label((al>40)&(yy>=140)); boca=np.zeros_like(vis)
    for k in range(1,n+1):
      m=lb==k; cy_,cx_=nd.center_of_mass(m)
      if abs(cx_-210)<28 and m.sum()>15: boca|=m
    boca=nd.binary_dilation(boca,iterations=1)
    for nome,m in (('sobrancelhas',sob),('olhos',olho),('boca',boca)):
      Image.fromarray(np.dstack([F[...,:3],al*m]).astype(np.uint8)).save(f'kf/{nome}{ri}{ci}.png')
c=Image.new('RGBA',(3*3*130,5*130),(240,180,120,255))
for k,nome in enumerate(('sobrancelhas','olhos','boca')):
  for ri in range(5):
    for ci in range(3):
      im=Image.open(f'kf/{nome}{ri}{ci}.png').crop((140,40,280,180)).resize((130,130)); c.alpha_composite(im,(k*390+ci*130,ri*130))
c.convert('RGB').save('kfv2.png')
