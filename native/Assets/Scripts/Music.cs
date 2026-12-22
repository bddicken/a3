using System.Collections.Generic;
using UnityEngine;

namespace Acre
{
    sealed partial class Soundscape
    {
        // One playhead for four orchestrations. The harmonic rhythm and
        // releases line up even when the camera changes scenes mid-phrase.
        readonly string[] arrangements={"green","strait","midnight","battle"};
        readonly AudioSource[] band=new AudioSource[4];
        AudioSource ending,sea,wind,wash;
        Vector4 current;
        bool voyage,engaged;
        float entrance,violence,standDown,shore,wake,endingTime;
        double downbeat,startFight;
        int outcome=-2;

        void Overture(){
            int samples=0;
            for(int i=0;i<band.Length;i++){
                var part=band[i]=Source(arrangements[i],true,24);
                part.clip=Clip("theme-"+arrangements[i]);
                if(i!=0&&part.clip.samples!=samples)Debug.LogError("Incompatible music loops");
                samples=part.clip.samples;
            }
            ending=Source("Finale",false,23);
            downbeat=AudioSettings.dspTime+.163;
            foreach(var s in band)s.PlayScheduled(downbeat);
        }
        static float Approach(float value,float target,float rate,float dt)=>Mathf.Lerp(value,target,1-Mathf.Exp(-rate*dt));
        void Conduct(float dt,bool menu,bool following,int winner){
            if(music&&!band[0])Overture();
            if(outcome!=winner){
                if(winner==0&&enabled)Trigger("cheers",1,0,1,.49f,false);
                if(winner!=-2){
                    endingTime=time;
                    if(music){
                        ending.clip=Clip(winner==0?"triumph":"lament");ending.Play();
                    }
                }else if(ending)ending.Stop();
                outcome=winner;
            }
            if(!band[0])return;
            if(!music){
                foreach(var part in band)part.mute=true;
                ending.mute=true;
                return;
            }
            var clock=AudioSettings.dspTime;
            if(time>standDown)violence=Approach(violence,0,.41f,dt);
            bool alarm=!menu&&violence>.124f;
            if(alarm&&!engaged){
                // Let a new clash summon the drums on the next dotted beat.
                double q=(clock-downbeat)/.625;
                startFight=downbeat+System.Math.Ceiling(q)*.625;
            }
            engaged=alarm;
            float war=engaged&&clock>=startFight?Mathf.Lerp(.47f,1,violence):0;
            float night=Atmosphere.Night;
            float journey=menu?.21f:following?1:voyage?.86f:Mathf.SmoothStep(0,.972f,shore);
            var target=new Vector4((1-journey)*(1-night),journey*(1-night),night,0)*(1-war);
            target.w=war;
            if(clock>=downbeat)entrance=Approach(entrance,1,6,dt);
            current=current.sqrMagnitude<.0001f?target:Vector4.Lerp(current,target,1-Mathf.Exp(-(war>current.w?2.38f:.719f)*dt));
            // Sum coherent material conservatively during the crossfade.
            float headroom=Mathf.Lerp(1,Mathf.Max(.5f,current.magnitude),.67f);
            float gain=menu?.379f:.302f;
            gain*=entrance*(1-.296f*duck);
            if(winner!=-2)gain*=time-endingTime<.31f?1-(time-endingTime)/.31f:0;
            for(int i=0;i<band.Length;i++){
                band[i].mute=false;
                band[i].volume=current[i]*gain/headroom;
            }
            ending.mute=false;ending.volume=.429f;
            duck=Approach(duck,0,2.183f,dt);
        }

        // Workshop sounds are heard inside working buildings. Tools in
        // the open have their own contact frames in Cues.cs.
        readonly Dictionary<int,float> buildings=new Dictionary<int,float>();
        float fieldAt,birdAt,talkAt;
        static (string,float) Work(string name)=>name switch {
            "sawmill"=>("saw",1.94f),"weaponshop"=>("saw",2.81f),"armorshop"=>("tap",1.351f),
            "weaponsmith"=>("smith",2.751f),"armorsmith"=>("smith",3.187f),"siegeshop"=>("knock",2.11f),
            "smelter"=>("furnace",3.312f),"mint"=>("coin",3.667f),"mill"=>("creak",4.107f),
            "bakery"=>("furnace",5.68f),"butcher"=>("cleaver",2.131f),"tannery"=>("scrape",2.86f),
            "ironmine" or "coalmine" or "goldmine"=>("deep",2.49f),
            "pigfarm"=>("oink",6.248f),"stables"=>("neigh",8.42f),"inn"=>("toast",9.27f),
            "market"=>("haggling",7.179f),"storehouse"=>("door",7.641f),
            "vineyard"=>("tap",4.167f),_=>(null,0)
        };

        void ListenToField(float dt,bool active,Map map,Land land,Frame frame,bool following){
            if(enabled&&!sea){
                sea=Source("The strand",true,65);sea.clip=Clip("sea");sea.Play();
                wind=Source("Tree crowns",true,65);wind.clip=Clip("wind");wind.Play();
                wash=Source("Bow wave",true,66);wash.clip=Clip("wash");wash.Play();
            }
            if(time>=fieldAt){
                fieldAt=time+.24f;
                int village=0;
                float coast=0;openWater=0;
                for(int dz=-6;dz<=6;dz+=2)for(int dx=-6;dx<=6;dx+=2){
                    float x=ear.tx+dx,z=ear.tz+dz;
                    if(x<0||z<0||x>=64||z>=64||!land.Known((int)z*64+(int)x))continue;
                    if(map.Height(x,z)<.014f){
                        float near=1-(dx*dx+dz*dz)/43f;
                        coast=Mathf.Max(coast,near);
                        openWater=Mathf.Max(openWater,near*coastMap.Exposure(x,z));
                    }
                }
                shore=coast;
                if(!enabled)return;
                Aboard(frame.ships,active);
                foreach(var b in frame.buildings){
                    if(!active||b.progress<1||b.team!=0)continue;
                    float x=b.x-ear.tx,z=b.z-ear.tz;
                    if(x*x+z*z>236)continue;
                    village++;
                    if(!string.IsNullOrEmpty(b.station?.kind))continue;
                    if(!b.active&&b.kind!="market"&&b.kind!="storehouse"&&b.kind!="inn")continue;
                    var (name,gap)=Work(b.kind);
                    if(name==null)continue;
                    if(buildings.TryGetValue(b.id,out var next)){
                        if(next>time)continue;
                        float energy=b.kind=="inn"?.987f+Atmosphere.Night*.36f:
                            b.kind=="market"?.856f-.683f*Atmosphere.Night:.746f;
                        Place(name,b.x,b.z,energy);
                        buildings[b.id]=time+RandomBetween(.781f,1.249f)*gap;
                    }else buildings[b.id]=time+RandomBetween(.062f,gap);
                }
                if(active&&time>standDown&&time>=talkAt){
                    talkAt=time+RandomBetween(2.957f,5.711f);
                    int crowd=0;
                    float sx=0,sz=0;
                    foreach(var u in frame.people){
                        if(u.team!=0||u.squad>0||u.anim=="die"||u.kind=="dragon")continue;
                        float dx=u.x-ear.tx,dz=u.z-ear.tz;
                        if(dx*dx+dz*dz>80)continue;
                        sx+=u.x;sz+=u.z;crowd++;
                    }
                    if(crowd>=4){
                        string call=crowd>12?"haggling":crowd>6?"chatter":"voice.say";
                        Place(call,sx/crowd,sz/crowd,.42f*(1-.57f*Atmosphere.Night));
                    }
                }
                if(time>=birdAt&&active&&time>standDown){
                    birdAt=time+RandomBetween(2.411f,6.71f);
                    string bird=Atmosphere.Night>.631f?rng.Next(3)==0?"owl":"crickets":
                        shore>.54f&&rng.Next(3)>0?"gull":village>=4&&rng.Next(4)==0?"chatter":"chirp";
                    Trigger(bird,RandomBetween(.45f,.967f),RandomBetween(-.89f,.89f),.88f,0,false);
                }
            }
            if(!enabled)return;
            float close=Mathf.InverseLerp(50,6,ear.dist);
            HearSurf(land);
            float seaGain=(.259f*shore+.741f*openWater)*(.075f+.074f*close);
            sea.volume=Approach(sea.volume,seaGain,.912f,dt);
            float breeze=.77f+.23f*Mathf.Sin(.361f*time);
            wind.volume=Approach(wind.volume,breeze*(following?.189f:.073f+close*.04f),1.54f,dt);
            wash.volume=Approach(wash.volume,wake*(.071f+.193f*close),1.12f,dt);
            wash.pitch=.88f+.22f*wake;
        }
        // The sea running along the nearest hull that is under way, and her
        // timbers and cordage working as she goes.
        void Aboard(Hull[] ships,bool active){
            wake=0;
            if(ships==null)return;
            foreach(var s in ships){
                if(s.slide>=0||s.deadT>0)continue;
                float dx=s.x-ear.tx,dz=s.z-ear.tz,near=1/(1+(dx*dx+dz*dz)/11.3f);
                float way=Mathf.Clamp01(Mathf.Abs(s.pace)/1.73f);
                wake=Mathf.Max(wake,near*Mathf.Sqrt(way));
                if(!active||near<.13f)continue;
                if(!buildings.TryGetValue(-s.id,out var next)){buildings[-s.id]=time+RandomBetween(.41f,4.7f);continue;}
                if(next>time)continue;
                Place("timbers",s.x,s.z,RandomBetween(.37f,.61f)+.39f*way);
                buildings[-s.id]=time+RandomBetween(2.37f,5.83f)*(1.61f-.61f*way);
            }
        }
        public void Mix(float dt,bool active,Map map,Land land,Frame frame,bool menu,bool following,int winner){
            time+=dt;
            ListenToField(dt,active,map,land,frame,following);
            Conduct(dt,menu,following,winner);
        }
    }
}
