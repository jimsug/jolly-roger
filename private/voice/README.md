`cohort-campp-v1.f32` is the cohort the voice dingword own-voice gate
normalises speaker scores against (`imports/lib/voiceModel.ts`): 185 CAM++
speaker embeddings, 512 little-endian float32s each, from 3 s windows of 20
speakers in [LibriSpeech](https://www.openslr.org/12) dev-clean, which is
licensed CC BY 4.0 (Vassil Panayotov, Guoguo Chen, Daniel Povey and Sanjeev
Khudanpur). The setup page's model install copies it into the image bucket
with the rest of the model.
