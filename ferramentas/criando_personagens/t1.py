import numpy as np, json, cv2, sys
from PIL import Image
from scipy import ndimage as nd
O=json.load(open('p2.json'))
def corpo(n): return np.asarray(Image.open(f'pecas/{n}_corpo.png').convert('RGBA')).astype(np.float32)
def celula(n,ri,ci,B):
  o=O[n]; s=o['s']; p=o['p']
  C=np.asarray(Image.open(f'pecas/{n}_c{ri}{ci}.png').convert('RGBA')).astype(np.float32)
  d=o['des'][f'{ri}{ci}']; C=cv2.resize(C,(round(C.shape[1]*s),round(C.shape[0]*s)),interpolation=cv2.INTER_AREA)
  ox,oy=round(p[0]-d[0]*s),round(p[1]-d[1]*s); A=np.zeros_like(B)
  h,w=C.shape[:2]; y0,x0=max(0,oy),max(0,ox); y1,x1=min(B.shape[0],oy+h),min(B.shape[1],ox+w)
  A[y0:y1,x0:x1]=C[y0-oy:y1-oy,x0-ox:x1-ox]; return A
def lab(a): return cv2.cvtColor(np.clip(a[...,:3],0,255).astype(np.uint8),cv2.COLOR_RGB2LAB).astype(np.float32)
def rosto(n,B,C0):
  o=O[n]; s=o['s']; x,y=o['p']; w,h=o['tam0']; w*=s; h*=s
  # semente: centro dos traços que mudam (olhos/boca) da célula normal
  L=lab(B); D=np.abs(lab(C0)-L).sum(2)*(C0[...,3]>200)*(B[...,3]>200)
  box=np.zeros(D.shape,bool); box[int(y+h*.3):int(y+h*.95),int(x+w*.2):int(x+w*.8)]=1
  m=(D>60)&box
  if m.sum()<50: cy,cx=y+h*.62,x+w*.5
  else: cy,cx=nd.center_of_mass(m)
  cy,cx=int(cy),int(cx)
  # cor da pele: mediana perto da semente no corpo onde é claro
  yy,xx=np.mgrid[:B.shape[0],:B.shape[1]]
  viz=(abs(yy-cy)<40)&(abs(xx-cx)<40)&(B[...,3]>250)&(L[...,0]>90)
  ref=np.median(L[viz],0)
  dist=np.sqrt(((L-ref)**2*[.5,1,1]).sum(-1))
  pele=(dist<22)&(B[...,3]>250)
  lb,k=nd.label(pele)
  # componente maior perto da semente
  r=lb[max(0,cy-60):cy+60,max(0,cx-60):cx+60]; ids,cs=np.unique(r[r>0],return_counts=True)
  fc=lb==ids[np.argmax(cs)]
  fc=nd.binary_fill_holes(nd.binary_closing(fc,iterations=3))
  return fc,(cy,cx)
if __name__=='__main__':
  G=Image.new('RGB',(10*220,220),'white')
  for i,n in enumerate(O):
    B=corpo(n); C0=celula(n,0,0,B); fc,(cy,cx)=rosto(n,B,C0)
    o=O[n]; x,y=o['p']; w,h=o['tam0']; s=o['s']
    V=B[...,:3].copy(); V[fc]=V[fc]*.5+np.array([0,255,0])*.5; V[cy-3:cy+3,cx-3:cx+3]=[255,0,0]
    im=Image.fromarray(V.astype(np.uint8)).crop((int(x),int(y),int(x+w*s),int(y+h*s))).resize((220,220)); G.paste(im,(i*220,0))
    np.save(f'fc_{n}.npy',fc)
  G.save('rostos.png')
