const define = (name, layout, cylinders, liters, fuel, turbo, idle, redline, order, pipe, shape, boost=1) =>
 ({name,layout,cylinders,liters,fuel,turbo,idle,redline,order,pipe,shape,boost});
export const PRESETS = {
 f6a:define('Suzuki F6A','I3',3,.657,'gas',false,920,7200,[1,3,2],[138,338,820],[.20,.48,.13,.16]),
 hd:define('Toyota 1HD-FTE','I6',6,4.164,'diesel',true,700,4200,[1,5,3,6,2,4],[76,191,486],[.06,.66,.27,.10],1),
 mazda:define('Mazda 13B-REW','R2',2,1.308,'gas',true,900,8000,[1,2],[184,466,1050],[.47,.36,.09,.26],1.15),
};
Object.assign(PRESETS,{
 m13a:define('Suzuki M13A','I4',4,1.328,'gas',false,810,6800,[1,3,4,2],[117,284,711],[.28,.53,.12,.18]),
 kz:define('Toyota 1KZ-TE','I4',4,2.982,'diesel',true,760,4350,[1,3,4,2],[92,220,560],[.14,.62,.24,.12],.9),
 jz:define('Toyota 2JZ-GTE','I6',6,2.997,'gas',true,800,7300,[1,5,3,6,2,4],[108,287,851],[.39,.51,.11,.24],1.15),
 uz:define('Toyota 1UZ-FE','V8',8,3.969,'gas',false,720,6500,[1,8,4,3,6,5,7,2],[85,205,565],[.10,.72,.10,.16]),
 r20:define('Mazda 20B','R3',3,1.962,'gas',true,850,7600,[1,2,3],[164,394,950],[.43,.43,.08,.21],.97),
 yamz:define('ЯМЗ-238','V8',8,14.86,'diesel',false,570,2300,[1,5,4,2,6,3,7,8],[66,166,396],[.05,.78,.31,.07]),
});
export const MODEL_ORDER=['f6a','m13a','kz','hd','jz','uz','mazda','r20','yamz'];
export const caption=p=>[p.layout.startsWith('R')?'Роторный '+p.layout.slice(1)+'×':p.layout.replace(/^I/,'R'),
 p.fuel==='diesel'?'дизель':'бензин',p.turbo?'турбо':'атмо'].join(' · ');
