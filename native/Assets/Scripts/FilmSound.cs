using System;
using System.IO;
using System.Text;
using Unity.Collections;
using UnityEngine;

namespace Acre
{
    public sealed partial class Village
    {
        // Render the Unity mix at the same capture rate as the pictures.
        // This path is opt-in, silent at the speakers, and never records a mic.
        sealed class FilmSound : IDisposable {
            BinaryWriter writer;
            readonly int rate;
            int bytes;
            float peak;
            bool heard;
            double power;
            public FilmSound(){
                // Unity requests whole DSP blocks. With a 1024-frame device
                // buffer a 60 fps take can otherwise request zero samples on
                // every frame. Change only this offline capture process.
                var cfg=AudioSettings.GetConfiguration();
                if(cfg.dspBufferSize>cfg.sampleRate/Time.captureFramerate){
                    cfg.dspBufferSize=512;
                    if(!AudioSettings.Reset(cfg))throw new InvalidOperationException("Cannot set the capture block size");
                }
                AudioSettings.GetDSPBufferSize(out var block,out _);
                Debug.Log($"Acre audio capture {AudioSettings.outputSampleRate} Hz, block {block}, {Time.captureFramerate} fps");
                if(AudioSettings.speakerMode!=AudioSpeakerMode.Stereo)
                    throw new InvalidOperationException("Film sound requires stereo output");
                rate=AudioSettings.outputSampleRate;
                if(!AudioRenderer.Start())throw new InvalidOperationException("Cannot start the Unity audio renderer");
            }
            public void Begin(string path){
                Close();
                writer=new BinaryWriter(File.Create(path));
                bytes=0;peak=0;power=0;
                writer.Write(Encoding.ASCII.GetBytes("RIFF"));writer.Write(0);
                writer.Write(Encoding.ASCII.GetBytes("WAVEfmt "));writer.Write(16);
                writer.Write((short)1);writer.Write((short)2);
                writer.Write(rate);writer.Write(rate*4);writer.Write((short)4);writer.Write((short)16);
                writer.Write(Encoding.ASCII.GetBytes("data"));writer.Write(0);
            }
            public void Mix(bool keep){
                int n=AudioRenderer.GetSampleCountForCaptureFrame();
                if(n==0)return;
                using var buffer=new NativeArray<float>(2*n,Allocator.Temp,NativeArrayOptions.UninitializedMemory);
                if(!AudioRenderer.Render(buffer))throw new InvalidOperationException("Audio renderer stopped");
                if(!keep){
                    if(!heard)foreach(float v in buffer)if(Mathf.Abs(v)>.01f){heard=true;break;}
                    return;
                }
                foreach(var sample in buffer){
                    peak=Mathf.Max(peak,Mathf.Abs(sample));power+=sample*sample;
                    writer.Write((short)Mathf.RoundToInt(Mathf.Clamp(sample,-1,1)*32767));
                }
                bytes+=n*4;
            }
            public void CheckPlayback(){
                if(heard)Debug.Log("Acre mixed sound verified");
                else Debug.LogError("Acre verification failed: silent mix");
            }
            void Close(){
                if(writer==null)return;
                writer.Seek(4,SeekOrigin.Begin);writer.Write(bytes+36);
                writer.Seek(40,SeekOrigin.Begin);writer.Write(bytes);
                writer.Dispose();writer=null;
                if(bytes==0)Debug.LogError("Acre film has no audio samples");
                Debug.Log($"Acre mix {bytes/4} sample frames at {rate} Hz, peak {peak:F4}, RMS {Math.Sqrt(power/Math.Max(1,bytes/2)):F5}");
            }
            public void Dispose(){Close();AudioRenderer.Stop();}
        }
        FilmSound soundTake;
    }
}
