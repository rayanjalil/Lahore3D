# Turns the packed 1024 px surface textures into WebP, with a half-size set for the presets below Ultra: python web_textures.py <folder of _a.jpg and _n.jpg files>
import glob,os,sys,concurrent.futures as cf
from PIL import Image
SRC=sys.argv[1] if len(sys.argv)>1 else '.'; D='public/assets/tex/'
def job(f):
    k=os.path.basename(f)[:-4]; im=Image.open(f).convert('RGB'); q=88 if k.endswith('_n') else 84; im.save(f'{D}{k}.webp',quality=q-(6 if k.endswith('_n') else 4),method=6); im.resize((512,512),Image.LANCZOS).save(f'{D}half/{k}.webp',quality=q,method=6); return os.path.getsize(f),os.path.getsize(f'{D}{k}.webp'),os.path.getsize(f'{D}half/{k}.webp')
if __name__=='__main__':
    os.makedirs(D+'half',exist_ok=True); fs=sorted(glob.glob(os.path.join(SRC,'*_[an].jpg')))
    with cf.ProcessPoolExecutor(7) as ex: r=list(ex.map(job,fs))
    print(len(fs),'textures: jpg %.1f MB, webp %.1f MB, half %.1f MB'%tuple(sum(x[i] for x in r)/1e6 for i in range(3)))
