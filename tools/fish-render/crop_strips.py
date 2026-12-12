from PIL import Image, ImageDraw
import glob, json, os
SRC='/tmp/claude-1000/render/out'; DST='/home/aa/.config/Claude/scratch-workspaces/ec734acf-f203-4ef1-aca4-2a103f94c7da/cfcab07b-838f-4e08-af54-fd837b4d5e7b/scratch-2026-12-12-a877b3/fishing-game/assets/images/fish3d'
os.makedirs(DST, exist_ok=True)
S=384; meta={}
sheet=[]
for f in sorted(glob.glob(SRC+'/f_*.png')):
    name=os.path.basename(f)[2:-4]
    im=Image.open(f).convert('RGBA'); n=im.width//S
    frames=[im.crop((i*S,0,(i+1)*S,S)) for i in range(n)]
    box=None
    for fr in frames:
        b=fr.getbbox()
        if b: box=b if box is None else (min(box[0],b[0]),min(box[1],b[1]),max(box[2],b[2]),max(box[3],b[3]))
    pad=4; box=(max(0,box[0]-pad),max(0,box[1]-pad),min(S,box[2]+pad),min(S,box[3]+pad))
    touches = box[0]==0 or box[1]==0 or box[2]==S or box[3]==S
    fw,fh=box[2]-box[0],box[3]-box[1]
    out=Image.new('RGBA',(fw*n,fh))
    for i,fr in enumerate(frames): out.paste(fr.crop(box),(i*fw,0))
    out.save(f'{DST}/{name}.png',optimize=True)
    meta[name]={'frames':n,'w':fw,'h':fh}
    print(name, fw, fh, 'CLIPPED' if touches else '')
    sheet.append((name,out))
json.dump(meta,open(f'{DST}/meta.json','w'),indent=1)
W=1400; rows=[]
for name,out in sheet:
    th=110; fw=out.width//12; tw=max(1,round(fw*th/out.height))
    r=Image.new('RGBA',(W,th+18),(30,70,130,255)); d=ImageDraw.Draw(r); d.text((4,2),name,fill=(255,255,0,255))
    for i in range(6):
        fr=out.crop((i*2*fw,0,(i*2+1)*fw,out.height)).resize((tw,th))
        r.alpha_composite(fr,(4+i*(tw+6),16))
    rows.append(r)
c=Image.new('RGB',(W,sum(r.height for r in rows)))
y=0
for r in rows: c.paste(r.convert('RGB'),(0,y)); y+=r.height
c.save('/tmp/claude-1000/final_strips.jpg',quality=85)
