using UnityEngine;

namespace Acre
{
    // Always walk back up the same steps. A hard battle should never leave
    // the next quiet valley with its grass, lighting or smoothing turned off.
    public sealed class AutoQuality
    {
        static readonly (int res,int terrain,int light,int aa)[] levels={
            (5,4,4,3),(4,4,4,3),(3,4,4,3),(2,4,4,3),
            (2,3,4,3),(2,2,3,3),(1,2,2,2)
        };
        int index;
        float average,settle,slow,fast;
        public (int res,int terrain,int light,int aa) Current=>levels[index];
        public AutoQuality()=>Reset();
        public void Reset(){
            index=0;
            Settle();
        }
        void Settle(){
            average=1/60f;
            settle=3;
            slow=fast=0;
        }
        public bool Advance(float dt){
            // Ignore app switches and bound the influence of an isolated hitch.
            if(dt<=0||dt>.25f)return false;
            float sample=Mathf.Min(dt,average*1.5f+.004f);
            average+=(sample-average)*(1-Mathf.Exp(-2*average));
            if(settle>0){settle-=dt;return false;}
            slow=average>(Current.res>2?1/45f:1/40f)?slow+dt:0;
            fast=average<1/55f?fast+dt:0;
            if(slow>=1.5f&&index<levels.Length-1)index++;
            else if(fast>=8&&index>0)index--;
            else return false;
            Settle();
            return true;
        }
    }
}
