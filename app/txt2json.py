import json,sys,re,os
D='/tmp/build/tx'
es=json.load(open(D+'/es.json')); keys=list(es)
for f in sys.argv[1:]:
    l=os.path.basename(f).split('.')[0]
    lines=[x for x in open(f).read().split('\n') if x.strip()!='']
    assert len(lines)==len(keys), (l,len(lines),len(keys))
    out={}
    for k,v in zip(keys,lines):
        v=v.strip()
        # comprobaciones: mismos marcadores {n} y mismas etiquetas/enlaces
        if sorted(re.findall(r'\{\d\}',es[k]))!=sorted(re.findall(r'\{\d\}',v)): print(l,k,'MARCADORES',v)
        if sorted(re.findall(r'href="[^"]+"|</?(?:a|b|span)\b',es[k]))!=sorted(re.findall(r'href="[^"]+"|</?(?:a|b|span)\b',v)): print(l,k,'ETIQUETAS',v)
        out[k]=v
    json.dump(out,open(f'{D}/{l}.json','w'),ensure_ascii=False,indent=0)
    print(l,'ok')
