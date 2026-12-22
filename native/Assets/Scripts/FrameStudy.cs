using System;
using UnityEngine;
namespace Acre
{
    // Only active for the timed -acreShots windows. Include frame pacing
    // and stalls in the totals, keeping them separate from game-side work.
    sealed class FrameStudy
    {
        public enum Pass { Other, Input, Rules, Map, Buildings, People, Apply, Audio, Actors, Scenery, Mix, Interface }
        const int Passes=(int)Pass.Interface+1;
        readonly double[] totals=new double[Passes],frame=new double[120];
        readonly double[,] timing=new double[120,Passes];
        readonly int[] collected=new int[120];
        readonly int collections=GC.CollectionCount(0);
        int count;
        double start=Now,last=Now;
        static double Now=>Time.realtimeSinceStartupAsDouble*1000;
        public void Mark(Pass pass){
            double at=Now;
            timing[count,(int)pass]+=at-last;
            totals[(int)pass]+=at-last;
            last=at;
        }
        public void Next(){
            Mark(Pass.Other);
            collected[count]=GC.CollectionCount(0)-collections;
            frame[count++]=last-start;
            start=last;
        }
        public void Report(){
            if(Array.IndexOf(Environment.GetCommandLineArgs(),"-acreTimings")>=0){
                var samples=new System.Text.StringBuilder();
                samples.AppendLine("Acre sample frame ms gc "+string.Join(" ",Enum.GetNames(typeof(Pass))));
                for(int i=0;i<count;i++){
                    int cycles=collected[i]-(i==0?0:collected[i-1]);
                    samples.Append($"Acre sample {i} {frame[i]:F3} {cycles}");
                    for(int j=0;j<Passes;j++)samples.Append($" {timing[i,j]:F3}");
                    samples.AppendLine();
                }
                Debug.Log(samples.ToString());
            }
            Array.Sort(frame);
            double sum=0;
            foreach(double ms in frame)sum+=ms;
            string labels="";
            foreach(Pass pass in Enum.GetValues(typeof(Pass)))labels+=$" {pass} {totals[(int)pass]/count:F2}";
            Debug.Log($"Acre timing ms mean {sum/count:F2}, p50 {frame[59]:F2}, p95 {frame[113]:F2}, max {frame[119]:F2}, collections {GC.CollectionCount(0)-collections}.{labels}");
        }
    }
}
