using System;
using UnityEngine;

namespace Acre
{
    // The simulation owns discovery. Only the displayed coverage eases, so
    // a new order or another discovery never restarts an unfinished reveal.
    public sealed class ExplorationMask
    {
        const int Side=64;
        static readonly int[] Wide={1,2,3,4,5,6,7,8,7,6,5,4,3,2,1};
        static readonly int[] Local={1,4,10,17,20,17,10,4,1};
        readonly float[] across=new float[Side*Side],nearby=new float[Side*Side],target=new float[Side*Side];
        readonly float[] shown=new float[Side*Side],speed=new float[Side*Side];
        bool moving;

        public ExplorationMask(int[] seen){
            Discover(seen);
            // New maps and restored saves start at their actual visibility.
            Array.Copy(target,shown,shown.Length);
        }

        public void Discover(int[] seen){
            // The broad fade alone would black out small openings such as a
            // supply cache revealed by a clue. Give each one a lit centre.
            Blur(seen,Wide,target);
            Blur(seen,Local,nearby);
            for(int i=0;i<seen.Length;i++){
                float fade=Mathf.InverseLerp(.18f,1,target[i]);
                float core=.74f*nearby[i]*nearby[i];
                target[i]=Mathf.Max(fade*Mathf.Sqrt(fade),core);
            }
            moving=true;
        }

        // Filter both axes only when sight changes. Beyond the map, samples
        // contribute zero with the same weight as any other unknown tile.
        void Blur(int[] seen,int[] kernel,float[] result){
            int radius=kernel.Length/2;
            float weight=0;
            foreach(int w in kernel)weight+=w;
            for(int i=0;i<seen.Length;i++){
                int x=i%Side,sum=0;
                for(int d=-radius;d<=radius;d++)
                    if(x+d>=0&&x+d<Side&&seen[i+d]>0)sum+=kernel[d+radius];
                across[i]=sum/weight;
            }
            for(int i=0;i<seen.Length;i++){
                float sum=0;
                for(int d=-radius;d<=radius;d++){
                    int j=i+Side*d;
                    if(j>=0&&j<seen.Length)sum+=across[j]*kernel[d+radius];
                }
                result[i]=sum/weight;
            }
        }

        public bool Advance(float dt,Color32[] tiles){
            if(!moving)return false;
            moving=false;
            // Exact critically damped step. At 4 sight updates per second a
            // rolling frontier can change target several times while opening.
            const float rate=7.5f;
            float decay=Mathf.Exp(-rate*dt);
            for(int i=0;i<shown.Length;i++){
                float offset=shown[i]-target[i];
                float step=(speed[i]+rate*offset)*dt;
                speed[i]=(speed[i]-rate*step)*decay;
                shown[i]=target[i]+(offset+step)*decay;
                if(Mathf.Abs(target[i]-shown[i])<.5f/255){
                    shown[i]=target[i];
                    speed[i]=0;
                }else moving=true;
                tiles[i].a=(byte)Mathf.RoundToInt(255*shown[i]);
            }
            return true;
        }
    }
}
