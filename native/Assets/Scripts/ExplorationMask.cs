using System;
using UnityEngine;

namespace Acre
{
    // The simulation owns discovery. Only the displayed coverage eases, so
    // a new order or another discovery never restarts an unfinished reveal.
    public sealed class ExplorationMask
    {
        const int Side=64,Radius=4;
        const float Weight=84;
        static readonly int[] Kernel={1,4,10,17,20,17,10,4,1};
        readonly float[] across=new float[Side*Side],target=new float[Side*Side],shown=new float[Side*Side];
        readonly float[] speed=new float[Side*Side];
        bool moving;

        public ExplorationMask(int[] seen){
            Discover(seen);
            // New maps and restored saves start at their actual visibility.
            Array.Copy(target,shown,shown.Length);
        }

        public void Discover(int[] seen){
            // A separable Gaussian rounds off single-tile steps. Zero
            // outside the map gives the border the same falloff as a frontier.
            for(int i=0;i<seen.Length;i++){
                int x=i%Side,sum=0;
                for(int d=-Radius;d<=Radius;d++)
                    if(x+d>=0&&x+d<Side&&seen[i+d]>0)sum+=Kernel[d+Radius];
                across[i]=sum/Weight;
            }
            for(int i=0;i<seen.Length;i++){
                float sum=0;
                for(int d=-Radius;d<=Radius;d++){
                    int j=i+Side*d;
                    if(j>=0&&j<seen.Length)sum+=across[j]*Kernel[d+Radius];
                }
                target[i]=sum/Weight;
            }
            moving=true;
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
