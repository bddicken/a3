using UnityEngine;

namespace Acre
{
    sealed partial class Actors
    {
        int result=-2;
        float finale;
        sealed partial class Person { public bool celebrated; }

        // Only the presentation clock runs behind the result board. Never
        // tick the world to get another frame of a leap, a fall or a salute.
        public void Result(int winner,float dt,Simulation rules,Vector3 eye){
            if(winner!=result){
                result=winner;finale=0;
                foreach(var a in people.Values)a.celebrated=false;
            }
            if(result==-2)return;
            finale+=dt;
            bool flight=false;
            foreach(var a in people.Values){
                if(a.drake!=null){flight=true;continue;}
                if(a.clip==null)continue;
                a.forcedFrame=-1;
                if(a.clip.name=="die")continue;
                float t=finale-.074f-.639f*Mathf.Repeat(a.id*.46783f,1);
                if(t<0)continue;
                bool joy=result==a.team;
                bool carrying=!string.IsNullOrEmpty(a.cargo);
                string name=carrying?CarryAction(a.cargo,true)
                    :!joy?"dejected":t<1.64f?"flourish":t<3.91f?"cheer":"idle";
                a.Change(Find(a.model,name),.208f,name=="idle"?a.id*.041f%4:0);
                if(a.celebrated||!joy||t<.391f||(eye-a.to).sqrMagnitude>1089)continue;
                a.celebrated=true;
                if(a.id%3!=0&&people.Count>14)continue;
                impacts.Celebrate(a.to+Vector3.up*(Horseman(a)?1.5f:.926f),.96f,11,a.team==1);
                if(a.id%4==0)impacts.Spark(a.to+Vector3.up*1.473f,4,.539f,false);
            }
            if(!flight)return;
            foreach(var e in rules.Finale(finale).people)if(people.TryGetValue(e.id,out var a)&&a.drake!=null){
                a.drake.state=e;a.to.y=e.flyY;
            }
        }
    }
}
