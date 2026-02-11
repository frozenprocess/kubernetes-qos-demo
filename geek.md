## This page is for geeks like me

## Talk HLS to me


### General questions

> Why hls?

Before netflix was a thing I built a streaming platform for a company to stream their lottery events and at time HLS was something that I researched a lot about. So I guess the answer is because I'm familiar with it.

> Wasn't there a better way to stream content? 

Yes, FFmpeg!

If you are serious about streaming make sure to use FFmpeg. Keep in mind I only created this project so I don't re-encode this short footage indefinitely. checkout [FF commands](#ffmpeg-wall-of-fame)



## FFmpeg wall of fame

These some some of the commands that I tested before making my own Go streaming server.

> Note: `-stream_loop -1` means an infinite loop, FFmpeg will stream this content forever or as long as your windows doesn't restart :D.

streaming the video in 4 qualities:
```zsh
ffmpeg -stream_loop -1 -i /Users/$USER/Desktop/ScreenFlow.mp4 \
-filter_complex "[0:v]split=4[v0][v1][v2][v3]; \
[v0]scale=2560:1440[v0out]; \
[v1]scale=1920:1080[v1out]; \
[v2]scale=1280:720[v2out]; \
[v3]scale=854:480[v3out]" \
-map "[v0out]" -map 0:a \
-map "[v1out]" -map 0:a \
-map "[v2out]" -map 0:a \
-map "[v3out]" -map 0:a \
-c:v libx264 \
-profile:v main \
-preset veryfast \
-g 50 \
-keyint_min 50 \
-sc_threshold 0 \
-b:v:0 8000k -maxrate:v:0 8500k -bufsize:v:0 12000k \
-b:v:1 5000k -maxrate:v:1 5350k -bufsize:v:1 7500k \
-b:v:2 2800k -maxrate:v:2 3000k -bufsize:v:2 4200k \
-b:v:3 1400k -maxrate:v:3 1600k -bufsize:v:3 2400k \
-c:a aac \
-ac 1 \
-ar 44100 \
-b:a 96k \
-f hls \
-hls_time 2 \
-hls_list_size 5 \
-hls_segment_filename "v%v/seg_%03d.ts" \
-master_pl_name master.m3u8 \
-var_stream_map "v:0,a:0 v:1,a:1 v:2,a:2 v:3,a:3" \
v%v/index.m3u8
```

Streaming with dimensions on the video:
```zsh
ffmpeg -i "/Users/$USER/Desktop/calico_qos_dance.mp4" \
-filter_complex "[0:v]split=4[v0][v1][v2][v3];[v0]scale=2560:1440,drawtext=fontfile=/System/Library/Fonts/Supplemental/Arial.ttf:text='2560x1440':x=20:y=20:fontsize=150:fontcolor=white:box=1:boxcolor=black@0.5[v0out];[v1]scale=1920:1080,drawtext=fontfile=/System/Library/Fonts/Supplemental/Arial.ttf:text='1920x1080':x=20:y=20:fontsize=123:fontcolor=white:box=1:boxcolor=black@0.5[v1out];[v2]scale=1280:720,drawtext=fontfile=/System/Library/Fonts/Supplemental/Arial.ttf:text='1280x720':x=20:y=20:fontsize=85:fontcolor=white:box=1:boxcolor=black@0.5[v2out];[v3]scale=854:480:flags=neighbor,drawtext=fontfile=/System/Library/Fonts/Supplemental/Arial.ttf:text='854x480':x=20:y=20:fontsize=65:fontcolor=white:box=1:boxcolor=black@0.5[v3out]" \
-map "[v0out]" -map 0:a \
-map "[v1out]" -map 0:a \
-map "[v2out]" -map 0:a \
-map "[v3out]" -map 0:a \
-c:v libx264 \
-profile:v main \
-preset veryfast \
-g 50 \
-keyint_min 50 \
-sc_threshold 0 \
-b:v:0 8000k -maxrate:v:0 8500k -bufsize:v:0 12000k \
-crf:v:1 20 -maxrate:v:1 1100k -bufsize:v:1 4000k \
-crf:v:2 24 -maxrate:v:2 800k -bufsize:v:2 2000k \
-crf:v:3 30 -maxrate:v:3 100k -bufsize:v:3 120k \
-x264-params:v:3 'psy=0:aq-mode=0:deblock=0,0' \
-c:a aac \
-ac 1 \
-ar 44100 \
-b:a 96k \
-f hls \
-hls_time 2 \
-hls_list_size 5 \
-hls_segment_filename 'v%v/seg_%03d.ts' \
-master_pl_name master.m3u8 \
-var_stream_map 'v:0,a:0 v:1,a:1 v:2,a:2 v:3,a:3' \
'v%v/index.m3u8'
```

Dash streaming
```zsh
ffmpeg -stream_loop -1 -i ~/Desktop/OG_cat.mp4 \
-filter_complex "[0:v]split=4[v0][v1][v2][v3]; \
[v0]scale=2560:1440[v0out]; \
[v1]scale=1920:1080[v1out]; \
[v2]scale=1280:720[v2out]; \
[v3]scale=854:480[v3out]" \
-map "[v0out]" -map 0:a \
-map "[v1out]" -map 0:a \
-map "[v2out]" -map 0:a \
-map "[v3out]" -map 0:a \
-c:v libx264 \
-profile:v main \
-preset veryfast \
-g 50 \
-keyint_min 50 \
-sc_threshold 0 \
-b:v:0 8000k -maxrate:v:0 8500k -bufsize:v:0 12000k \
-b:v:1 5000k -maxrate:v:1 5350k -bufsize:v:1 7500k \
-b:v:2 2800k -maxrate:v:2 3000k -bufsize:v:2 4200k \
-b:v:3 1400k -maxrate:v:3 1600k -bufsize:v:3 2400k \
-c:a aac \
-ac 1 \
-ar 44100 \
-b:a 96k \
-f dash \
-seg_duration 2 \
-window_size 5 \
-extra_window_size 5 \
-remove_at_exit 1 \
-use_template 1 \
-use_timeline 1 \
-init_seg_name "init.mp4" \
-media_seg_name "seg_$Number%03d$.m4s" \
-adaptation_sets "id=0,streams=v id=1,streams=a" \
manifest.mpd
```

```bash
ffmpeg -hide_banner -y -i ~/Desktop/OG_cat.mp4 \
-fflags +genpts -avoid_negative_ts make_zero -start_at_zero \
  -filter_complex '[0:v]split=4[v480][v720][v1080][v1440];[v480]scale=-2:480:flags=lanczos,format=yuv420p[v480o];[v720]scale=-2:720:flags=lanczos,format=yuv420p[v720o];[v1080]scale=-2:1080:flags=lanczos,format=yuv420p[v1080o];[v1440]scale=-2:1440:flags=lanczos,format=yuv420p[v1440o]' \
  \
  -map '[v480o]'  -map '0:a:0?' \
  -c:v:0 libx264 -profile:v:0 high -level:v:0 3.1 -preset veryfast -g 60 -keyint_min 60 -sc_threshold 0 \
  -b:v:0 1400k -maxrate:v:0 1600k -bufsize:v:0 2800k \
  -c:a:0 mp2 -b:a:0 128k -ar:a:0 48000 -ac:a:0 2 \
  -f mpegts output_480p.ts \
  \
  -map '[v720o]'  -map '0:a:0?' \
  -c:v:1 libx264 -profile:v:1 high -level:v:1 4.0 -preset veryfast -g 60 -keyint_min 60 -sc_threshold 0 \
  -b:v:1 3000k -maxrate:v:1 3400k -bufsize:v:1 6000k \
  -c:a:1 mp2 -b:a:1 160k -ar:a:1 48000 -ac:a:1 2 \
  -f mpegts output_720p.ts \
  \
  -map '[v1080o]' -map '0:a:0?' \
  -c:v:2 libx264 -profile:v:2 high -level:v:2 4.2 -preset veryfast -g 60 -keyint_min 60 -sc_threshold 0 \
  -b:v:2 6000k -maxrate:v:2 6800k -bufsize:v:2 12000k \
  -c:a:2 mp2 -b:a:2 192k -ar:a:2 48000 -ac:a:2 2 \
  -f mpegts output_1080p.ts \
  \
  -map '[v1440o]' -map '0:a:0?' \
  -c:v:3 libx264 -profile:v:3 high -level:v:3 5.1 -preset veryfast -g 60 -keyint_min 60 -sc_threshold 0 \
  -b:v:3 12000k -maxrate:v:3 13500k -bufsize:v:3 24000k \
  -c:a:3 mp2 -b:a:3 192k -ar:a:3 48000 -ac:a:3 2 \
  -f mpegts output_1440p.ts
```
