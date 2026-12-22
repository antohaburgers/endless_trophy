import {motors,check,weigh} from './Motors.js'
import {kit,fleet} from './Fleet.js'
export const boxes={'Короткая':[4.9,3,1.9,1.28,1],'Стандарт':[3.7,2.2,1.45,1,.81],'Дорожная':[3.1,1.98,1.4,1,.78,.59],'Краулер':[6.3,4,2.7,1.8,1.2]}
export const tyres={'Шоссе':[1.08,.64,.78,1.08,28],AT:[1,1,1,1,20],MT:[.94,1.15,1.16,.93,15],'Экстрим':[.82,1.32,1.4,.85,12],'Краулер':[1.03,1.04,1.3,.73,9]}
export const builds={
 'Jimny Scout':['jimny','f6',29,'Стандарт','AT',3.65],
 'Jimny Rotary':['jimny','13b',29,'Короткая','Краулер',4.2],
 'Jimny V8 Extreme':['jimny','sc',31,'Дорожная','MT',4],
 'LC76 Expedition':['lc','hd',35,'Стандарт','AT',4.4],
 'LC76 Heavy Diesel':['lc','yamz',37,'Короткая','MT',6],
 'Hilux Monster Crawler':['hilux','uz',42,'Краулер','Краулер',7],
 'Hilux KamAZ Experiment':['hilux','kamaz',44,'Краулер','Экстрим',8]
}
export function ready(name){
 const [id,m,size,box,tread,low]=builds[name]
 return kit(id,{size,lift:size>fleet[id].size?.1:0,rate:m==='hd'?.8:1,parts:{v:1,engine:motors[m],ratios:boxes[box],tread,pressure:tyres[tread][4],low,...(m==='kamaz'?{travel0:.68,travel1:.68,k0:44000,k1:24000}:{})}})
}
export const groups={
 'Коробка':{reverse:[1,8,.01,'Задний ход'],shiftTime:[.08,1.2,.01,'Смена, с'],stallK:[60,360,1,'Гидротрансф. K'],shiftCapacity:[200,3000,10,'Фрикцион, Н·м'],down:[550,5500,50,'Вниз, об/мин'],high:[.6,2.5,.01,'Ряд H'],low:[1,12,.05,'Ряд L'],finalDrive:[2,8,.01,'Пара обоих мостов'],split:[.15,.85,.01,'Доля переднего']},
 'Колёса':{pressure:[8,35,1,'Давление, psi'],width:[.16,.6,.005,'Ширина, м'],rimRadius:[.14,.28,.005,'Радиус диска, м'],mass:[15,120,1,'Масса колеса, кг'],inertia:[.6,36,.1,'Инерция, кг·м²'],kScale:[.7,1.25,.01,'Жёсткость ×'],damping:[400,1100,10,'Демпфер, Н·с/м'],grip:[.4,1.6,.01,'Сцепление ×'],roll:[.5,2,.05,'Сопротивление ×'],relaxX:[.08,.6,.01,'Продольная релаксация, м'],relaxY:[.15,1,.01,'Боковая релаксация, м']},
 'Шасси':{track:[1.2,2.3,.01,'Колея, м'],maxAngle:[.2,.78,.01,'Руль, рад'],rate:[.3,4,.05,'Руль, рад/с'],kingpinTrack:[0,2,.01,'Аккерман · база шкворней, м'],front:[300,6500,50,'Тормоз перед, Н·м'],rear:[300,6500,50,'Тормоз зад, Н·м'],ballast:[0,900,5,'Балласт, кг'],z:[-1,1,.01,'Назад, доля полубазы'],y:[.3,2,.05,'Высота груза, м'],pull:[10,90,1,'Лебёдка, кН']}
}
const axle={travel:[.15,.75,.005,'Полный ход, м'],preload:[0,.12,.005,'Поджатие, м'],k:[9000,140000,500,'Пружина, Н/м'],bump:[500,14000,50,'Сжатие, Н·с/м'],rebound:[500,18000,50,'Отбой, Н·с/м'],arb:[0,40000,100,'Стабилизатор, Н·м/рад'],beam:[35,260,1,'Мост без колёс, кг']}
for(const i of [0,1])groups[i?'Задний':'Передний']=Object.fromEntries(Object.entries(axle).map(([k,r])=>[k+i,r]))
export const diffs={open:'Открытый',lsd:'LSD',switch:'С кнопки',locked:'Заблокирован'}
export const layout={parttime:'Part-time',awd:'Постоянный'}
const fields=Object.assign({},...Object.values(groups))
export function validate(c){
 if(!Object.hasOwn(fleet,c.id)||!Number.isInteger(c.paint)||c.paint<0||c.paint>0xffffff)throw Error('Проверь автомобиль')
 const fit=kit(c.id,c),p=fit.parts
 for(const k of ['lift','size','rate'])if(fit[k]!==c[k])throw Error('Размер или лифт')
 if(c.parts&&!p)throw Error('Версия компонентов')
 if(!p)return fit
 for(const [k,v] of Object.entries(p)){
 if(k==='v')continue
 if(k==='engine'){p.engine=check(v);continue}
 if(k==='ratios'){
 if(!Array.isArray(v)||!v.length||v.length>8||v.some((x,i)=>!Number.isFinite(x)||x<.3||x>9||(i&&x>=v[i-1])))throw Error('Передачи должны идти по убыванию')
 continue
 }
 const opts={layout,tread:tyres,diff0:diffs,diff1:diffs,centre:diffs}
 if(Object.hasOwn(opts,k)&&typeof v==='string'&&Object.hasOwn(opts[k],v))continue
 if(!Object.hasOwn(fields,k)||!Number.isFinite(v)||v<fields[k][0]||v>fields[k][1])throw Error('Недопустимый параметр '+k)
 }
 if(p.rimRadius>c.size*.0127-.075)throw Error('Слишком большой диск')
 return fit
}
export function parts(P,p){
 if(!p)return P
 P.tuned=true
 const t=P.tire,dm=(p.mass??t.mass)-t.mass,track=p.track??P.track
 const items=[[p.ballast||0,p.y??.8,(p.z??0)*P.wheelbase/2]]
 for(const [i,a] of P.axles.entries()){
 const db=(p['beam'+i]??(a.mass-2*t.mass))-(a.mass-2*t.mass)
 items.push([db,t.radius,a.z],[2*dm,t.radius,a.z,track/2])
 }
 weigh(P,items)
 for(const [i,a] of P.axles.entries()){
 const beam=p['beam'+i]??(a.mass-2*t.mass)
 if(dm||p.track||p['beam'+i])a.rollInertia=(beam/3+2*(t.mass+dm))*(track/2)**2
 a.mass=beam+2*(t.mass+dm)
 for(const k in axle)if(k!=='beam'&&p[k+i]!=null)a[k]=p[k+i]
 if(p.track)a.kingpinX+=.5*(track-P.track)
 a.mode=p['diff'+i]||'switch'
 a.diff=a.mode==='lsd'?'lsd':'open'
 }
 if(dm&&!p.inertia)t.inertia*=1+dm/t.mass
 for(const [key,obj] of Object.entries({Колёса:t,Шасси:P.steer,Коробка:P.auto}))
 for(const k in groups[key])if(p[k]!=null&&!(key==='Шасси'&&!['maxAngle','rate','kingpinTrack'].includes(k)))obj[k]=p[k]
 if(p.width)t.widthIn=p.width/.0254
 t.tread=tyres[p.tread]
 P.track=track
 P.pull=p.pull??50
 for(const k of ['front','rear'])if(p[k])P.brakes[k]=p[k]
 if(p.ratios)P.auto.ratios=p.ratios
 if(p.finalDrive)P.finalDrive=p.finalDrive
 P.transfer.low=p.low??(P.id==='lc'?4.9:P.transfer.low)
 if(p.high)P.transfer.high=p.high
 if(p.layout)P.drive.layout=p.layout
 P.drive.centreSplit=p.split??.5
 if(P.drive.layout!=='parttime'){
 P.centerMode=p.centre||'switch'
 if(p.centre==='locked')P.drive.centre='locked'
 if(p.centre==='lsd')P.drive.viscous=70
 }
 return P
}
