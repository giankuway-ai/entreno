"""Un corredor que no existe: plan, siete semanas de sesiones, reloj, rutas y calles inventados. Lo usan las pruebas y las imágenes del README."""
import json
import math
import random
from datetime import datetime, timedelta
from pathlib import Path

E = Path(__file__).parent.parent
HOY = datetime(2027, 2, 17, 17, 30)
DIAS = 44
def vi(n): return bytes([n]) if n<128 else bytes([n&127|128])+vi(n>>7)
cam=lambda k,b: vi(k<<3|2)+vi(len(b))+b; zz=lambda n: vi(n*2 if n>=0 else -n*2-1); nu=lambda k,n: vi(k<<3)+vi(n)
def capa(nombre,Fs):  # Fs: (clase, nombre, tipo, puntos de 0 a 4096)
    V=[]; B=b""
    def v(x):
        if x not in V: V.append(x)
        return V.index(x)
    for k,n,tipo,Q in Fs:
        G=vi(9)+zz(Q[0][0])+zz(Q[0][1])+vi((len(Q)-1)<<3|2)+b"".join(zz(b[0]-a[0])+zz(b[1]-a[1]) for a,b in zip(Q,Q[1:]))+(vi(15) if tipo==3 else b"")
        B+=cam(2,cam(2,vi(0)+vi(v(k))+vi(1)+vi(v(n)))+nu(3,tipo)+cam(4,G))
    return cam(3,nu(15,2)+cam(1,nombre.encode())+B+cam(3,b"kind")+cam(3,b"name")+b"".join(cam(4,cam(1,x.encode())) for x in V)+nu(5,4096))
NC=["Calle Uno","Calle Dos","Calle Tres","Calle Cuatro","Calle Cinco"]
def cuadro(z,x,y):  # una ciudad que no existe, en líneas: cuadrícula, avenidas, parques y un lago
    e=2**(14-z); P=lambda u,v:(round((u/e-x)*4096),round((v/e-y)*4096)); x0,x1,y0,y1=x*e-.1,(x+1)*e+.1,y*e-.1,(y+1)*e+.1; S=[]; L=[]; H=[]
    for k in range(math.ceil(x0*9),int(x1*9)+1): S.append(("secondary" if k%5==0 else "residential",NC[k%5] if k%5 else "Avenida del Sol",2,[P(k/9+.012*math.sin(k),y0),P(k/9+.012*math.sin(k),y1)]))
    for k in range(math.ceil(y0*11),int(y1*11)+1): S.append(("secondary" if k%6==0 else "residential","Jirón Inventado" if k%6 else "Avenida Luna",2,[P(x0,k/11),P(x1,k/11)]))
    for k in range(int(x0+y0)-1,int(x1+y1)+2): S.append(("primary","Avenida Ejemplo",2,[P(k-y0+.35,y0),P(k-y1+.35,y1)]))
    for a in range(int(x0)-1,int(x1)+2):
        for b in range(int(y0)-1,int(y1)+2):
            r=lambda u,v,w,h,q,n:(q,n,3,[P(a+u,b+v),P(a+u+w,b+v),P(a+u+w,b+v+h),P(a+u,b+v+h)]); H+=[r(1/9+.02,2/11+.01,2/9-.03,2/11-.02,"park","Parque"),r(5/9+.02,7/11+.01,1/9-.03,1/11-.02,"park","Parque")]
            L.append(("water","Lago",3,[P(a+.86+.1*math.cos(t/12*2*math.pi),b+.3+.07*math.sin(t/12*2*math.pi)) for t in range(12)]))
    return capa("land",H)+capa("water_polygons",L)+capa("streets",S)+capa("street_labels",S)
def linea(P): 
    n=lambda v:(lambda x:"".join([chr((32|x>>5*i&31)+63) for i in range((max(1,x.bit_length())-1)//5)]+[chr((x>>5*((max(1,x.bit_length())-1)//5)&31)+63)]))(~(v<<1) if v<0 else v<<1); r="";a=b=0
    for la,lo in P: c,d=round(la*1e5),round(lo*1e5); r+=n(c-a)+n(d-b); a,b=c,d
    return r
def vuelta(a, b, c):  # en medio del océano
    return [(.0008*math.sin(k/3)+a*math.sin(k/48*2*math.pi)+c,-30+b*math.cos(k/48*2*math.pi)+.0006*math.cos(k/2)) for k in range(46)]
VUELTAS=[vuelta(.0062,.0095,0),vuelta(.0035,.0095,.0024),vuelta(.0062,.0048,.001)]


def siembra(d):  # d: Datos en una carpeta temporal
    R = random.Random(7); d.calle = cuadro; d.visto = lambda: int((HOY-timedelta(minutes=12)).timestamp()*1000); P = json.loads((E/"plan-ejemplo.json").read_text())
    co={"n":"Correr","tipo":"corre","min":20,"larga":True}; P["dias"]["R"]=[co if e["n"]=="Correr" else e for e in P["dias"]["R"]]; P["dias"]["A"].append(co); P["dias"]["B"].append(co)
    P|={"turno":["R"],"metas":{"Dominadas":30,"Fondos":40,"Correr":15},"programas":{"Dominadas":[{"p":1,"desde":6,"dias":[[3,4,3,3],[4,5,4,4],[5,5,4,5],[5,6,5,5],[6,6,5,6],[6,7,6,6]]},{"p":2,"desde":12,"dias":[[7,8,7,7],[8,8,7,8],[8,9,8,8],[9,9,8,9],[9,10,9,9],[10,10,9,10]]},{"p":3,"desde":20,"dias":[[12,13,12,12]]*6}],"Fondos":[{"p":1,"desde":8,"dias":[[5,6,5],[6,6,6],[7,7,6],[7,8,7],[8,8,8],[9,9,8]]},{"p":2,"desde":20,"dias":[[12,12,12]]*6}]},
     "carreras":{"suaves":[{"t":"sua","min":25},{"t":"rec","min":18}],"fuertes":[{"t":"int","r":5,"m":400,"min":32},{"t":"spr","r":6,"m":100,"min":25},{"t":"tem","min":28}]},"horario":{"Running":"m","Calistenia":"t","Pesas":"t"},"semana":{"desde":"2027-01-04","dias":[0,2,5],"larga":5,"horas":{str(k):{"Running":"07:00","Calistenia":"18:30","Pesas":"18:30"} for k in (0,2,5)}},
     "despues":{"Correr":[{"km":10,"min":60,"sem":6}]},"mapa":{"inicio":"2027-01-04","metaGym":20,"bloques":[{"n":"Base","que":"dominadas y correr","gym":[0]*5},{"n":"Fuerza","que":"vuelve el gym","gym":[0,0,1,1,1]},{"n":"Ritmo","que":"más rápido","gym":[1,1,2,2,1]},{"n":"Fondo","que":"más lejos","gym":[1,1,1,1,1]},{"n":"Carrera","que":"todo junto","gym":[1,1,1,0,0]}]}}
    (d.carpeta/"plan.json").write_text(json.dumps(P)); ms=lambda x:int(x.timestamp()*1000); u=0
    dom,dos=[P["programas"]["Dominadas"][i]["dias"] for i in (0,1)]; k=j=0; km=3.0
    for w in range(7):
        for q in (0,2,5):
            D=datetime(2027,1,4,7,0)+timedelta(days=7*w+q)
            if D.date()>=HOY.date() or (w,q)==(3,2): continue
            L=[]; tc="lar" if q==5 else ("sua" if q==0 else ("int","tem","rec")[w%3]) if w!=4 else "rec"
            if tc=="lar": km=round(km*(1.1 if w!=4 else 1),1)
            K=km if tc=="lar" else round(3.2+R.random(),1); e={"n":"Correr","series":[],"seg":int(K*(395 if tc in("lar","sua","rec") else 350)),"km":K,"tc":tc,"hora":"07:00"}
            if tc=="lar": e["larga"]=True
            if tc=="lar" or (w*3+q)%4==0: e|={"ruta":linea(VUELTAS[w%3]),"kms":[402,396,391,388][:int(K)]}
            L.append(e)
            if w==0 and q==0: L=[{"n":"Dominadas","series":[{"kg":0,"reps":8}],"prueba":True},{"n":"Fondos","series":[{"kg":0,"reps":10}],"prueba":True}]+L
            elif w!=4 and (q!=2 or w==0):
                if k<6: L=[{"n":"Dominadas","series":[{"kg":0,"reps":r} for r in dom[k]],"hora":"18:30"}]+L
                elif k==6: L=[{"n":"Dominadas","series":[{"kg":0,"reps":13}],"prueba":True,"hora":"18:30"}]+L
                else: L=[{"n":"Dominadas","series":[{"kg":0,"reps":r} for r in dos[k-7]],"hora":"18:30"}]+L
                k+=1
                if q!=2 and j<5: L.insert(1,{"n":"Fondos","series":[{"kg":0,"reps":r} for r in P["programas"]["Fondos"][0]["dias"][j]]}); j+=1
            u+=1; z=D+timedelta(minutes=52); d.guarda({"id":f"inventada-{u}","u":u,"dia":"R","empieza":ms(D),"termina":ms(z),"fecha":f"{D:%Y-%m-%d}","hora":f"{D:%H:%M}","ejercicios":L}|({"donde":{"p":[.0041,-30.0046],"n":"Casa"} if u%4==0 else {"p":[round(VUELTAS[0][0][0],5),round(VUELTAS[0][0][1],5)],"n":"Parque"}} if any(e["series"] for e in L) else {}))
    iso=lambda x:x.astimezone().isoformat(); Z=lambda n:HOY-timedelta(days=n)
    d.salud({"timestamp":iso(HOY),"sleep":[{"session_end_time":iso(Z(n).replace(hour=6)),"duration_seconds":60*(400+R.randrange(80))} for n in range(DIAS)],"daily_totals":[{"date":f"{Z(n):%Y-%m-%d}","steps":6200+R.randrange(4200),"active_calories":260+R.randrange(240)} for n in range(DIAS)],"heart_rate":[{"bpm":b+R.randrange(9),"time":iso(Z(n).replace(hour=7+i,minute=n%60))} for n in range(DIAS) for i,b in enumerate((56,140,80))]})
