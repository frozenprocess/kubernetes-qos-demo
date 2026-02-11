package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"regexp"
	"time"

	"github.com/gin-gonic/gin"
	appsv1 "k8s.io/api/apps/v1"
	apiv1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/rest"
	"k8s.io/utils/ptr"
)

var counter int
var initialTime = time.Now()

func main() {
	var serverHost string
	var serverPort string
	// inject some stuff into the html template
	var streama string
	var streamb string
	var clientset *kubernetes.Clientset

	serverHost = os.Getenv("SERVER_HOST")
	if serverHost == "" {
		serverHost = "0.0.0.0"
	}

	serverPort = os.Getenv("SERVER_PORT")
	if serverPort == "" {
		serverPort = "8080"
	}

	// Are we running inside a k8s cluster?
	config, err := rest.InClusterConfig()
	if err == nil {
		fmt.Println("Running inside a Kubernetes cluster")
		clientset, err = kubernetes.NewForConfig(config)
		if err != nil {
			panic(err.Error())
		}
		fh, _ := os.ReadFile("/var/run/secrets/kubernetes.io/serviceaccount/namespace")
		namespace := string(fh)
		if namespace == "" {
			// fallback to ServiceAccount namespace file
			ns, err := os.ReadFile("/var/run/secrets/kubernetes.io/serviceaccount/namespace")
			if err != nil {
				panic(err)
			}
			namespace = string(ns)
		}
		svc, err := clientset.CoreV1().
			Services(namespace).
			Get(context.Background(), "streama", metav1.GetOptions{})
		if err != nil {
			panic(err)
		}
		if len(svc.Status.LoadBalancer.Ingress) == 0 {
			panic("No Ingress found for streama service")
		}
		streama = fmt.Sprintf("http://%s:%d", svc.Status.LoadBalancer.Ingress[0].IP, svc.Spec.Ports[0].Port)

		svc, err = clientset.CoreV1().
			Services(namespace).
			Get(context.Background(), "streamb", metav1.GetOptions{})
		if err != nil {
			panic(err)
		}
		if len(svc.Status.LoadBalancer.Ingress) == 0 {
			panic("No Ingress found for streamb service")
		}
		streamb = fmt.Sprintf("http://%s:%d", svc.Status.LoadBalancer.Ingress[0].IP, svc.Spec.Ports[0].Port)
	} else {
		fmt.Println("Running outside a Kubernetes cluster")
		// not running in cluster, looks like someone is hunting a bug or two
		streama = fmt.Sprintf("http://%s:%s", "localhost", serverPort)
		streamb = fmt.Sprintf("http://%s:%s", "localhost", serverPort)
	}

	fmt.Println("HLS server running on http://" + serverHost + ":" + serverPort + "/main.m3u8")
	r := gin.Default()

	stop := make(chan struct{})
	go timekeeper(stop)
	defers := func() {
		close(stop)
	}
	defer defers()

	r.Static("/assets", "./assets")
	r.LoadHTMLFiles("templates/player.html")
	// Disable CORS and security headers
	// It is a cat dancing obviously no security risk here!!!
	r.Use(func(c *gin.Context) {
		c.Header("access-control-allow-origin", "*")
		c.Header("referrer-policy", "unsafe-url")
		c.Next()
	})

	r.GET("/main.m3u8", func(c *gin.Context) {
		c.Header("Content-Type", "application/vnd.apple.mpegurl")
		c.String(200, mainPlaylist())
	})

	r.GET("/:quality/index.m3u8", func(c *gin.Context) {
		quality := c.Param("quality")
		c.Header("Content-Type", "application/vnd.apple.mpegurl")
		c.String(200, playlist(quality, false))
	})

	r.GET("/stream/:quality/*segment", func(c *gin.Context) {
		quality := c.Param("quality")
		segment := c.Param("segment")
		c.Header("Content-Type", "video/MP2T")
		c.Header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
		c.Header("Pragma", "no-cache")
		// simple regex to extract segment number instead of using ffmpeg and encoding
		re := regexp.MustCompile(`^/segment([0-9]{3})\.ts$`)
		matches := re.FindStringSubmatch(segment)
		if len(matches) != 2 {
			c.AbortWithStatus(404)
			return
		}
		c.File(fmt.Sprintf("videos/%s/seg_%s.ts", quality, matches[1]))
	})

	r.GET("/loadGen", func(c *gin.Context) {
		exists, _ := clientset.AppsV1().Deployments("default").List(context.Background(), metav1.ListOptions{})
		if len(exists.Items) > 0 {
			c.String(200, "Load generator already running")
			return
		}

		deployment := &appsv1.Deployment{
			ObjectMeta: metav1.ObjectMeta{
				Name:      "load-generator",
				Namespace: "default",
			},
			Spec: appsv1.DeploymentSpec{
				Replicas: ptr.To[int32](2),
				Selector: &metav1.LabelSelector{
					MatchLabels: map[string]string{
						"app": "load-generator",
					},
				},
				Template: apiv1.PodTemplateSpec{
					ObjectMeta: metav1.ObjectMeta{
						Labels: map[string]string{
							"app": "load-generator",
						},
					},
					Spec: apiv1.PodSpec{
						Containers: []apiv1.Container{
							{
								Name:  "web",
								Image: "nginx:1.12",
								Ports: []apiv1.ContainerPort{
									{
										Name:          "http",
										Protocol:      apiv1.ProtocolTCP,
										ContainerPort: 80,
									},
								},
							},
						},
					},
				},
			},
		}

		clientset.AppsV1().Deployments("default").Create(context.Background(), deployment, metav1.CreateOptions{})

		c.String(200, "OK")
	})

	r.GET("/", func(c *gin.Context) {
		c.HTML(http.StatusOK, "player.html", gin.H{
			"title":   "Calico QoS Demo",
			"streama": streama,
			"streamb": streamb,
		})
	})

	r.Run(fmt.Sprintf("%s:%s", serverHost, serverPort))

}

func mainPlaylist() string {
	response := `#EXTM3U
#EXT-X-VERSION:6
#EXT-X-STREAM-INF:BANDWIDTH=8906688,AVERAGE-BANDWIDTH=8295869,RESOLUTION=2560x1440,CODECS="avc1.4d4032,mp4a.40.2"
1440p/index.m3u8

#EXT-X-STREAM-INF:BANDWIDTH=1515580,AVERAGE-BANDWIDTH=1370710,RESOLUTION=1920x1080,CODECS="avc1.4d4028,mp4a.40.2"
1080p/index.m3u8

#EXT-X-STREAM-INF:BANDWIDTH=1116719,AVERAGE-BANDWIDTH=1004300,RESOLUTION=1280x720,CODECS="avc1.4d401f,mp4a.40.2"
720p/index.m3u8

#EXT-X-STREAM-INF:BANDWIDTH=265885,AVERAGE-BANDWIDTH=244484,RESOLUTION=854x480,CODECS="avc1.4d401f,mp4a.40.2"
480p/index.m3u8
`

	return response
}

func playlist(quality string, lowLatency bool) string {

	if quality != "1440p" && quality != "1080p" && quality != "720p" && quality != "480p" {
		return "I see your call and raise you 400\n"
	}
	response := ""
	chunks := 6
	times := []float64{1.866667, 1.666667, 1.666667, 1.666667, 1.666667, 1.866667}
	for i := 0; i < chunks; i++ {
		// I know, but hey it's just a demo and I'm lazy :)
		if response == "" {
			response += "#EXTM3U\n"
			response += "#EXT-X-VERSION:6\n"
			// hls low latency in the future? https://developer.apple.com/documentation/http-live-streaming/enabling-low-latency-http-live-streaming-hls
			if lowLatency {
				response += "#EXT-X-SERVER-CONTROL:CAN-BLOCK-RELOAD=YES,PART-HOLD-BACK=1.0,CAN-SKIP-UNTIL=24.0\n"
			}
			response += "#EXT-X-TARGETDURATION:3\n"
			response += fmt.Sprintf("#EXT-X-MEDIA-SEQUENCE:%d\n", counter+i)
			response += "#EXT-X-INDEPENDENT-SEGMENTS\n"

		}
		if (counter+i)%6 == 0 {
			// Either write a binary modification function to change the MPEG2 pts/dts header on the fly
			// or use the #EXT-X-DISCONTINUITY tag to tell the viewer reset the clock and resync
			response += "#EXT-X-DISCONTINUITY\n"
		}

		response += fmt.Sprintf("#EXTINF:%f,\n", times[(counter+i)%6])
		response += fmt.Sprintf("/stream/%s/segment%03d.ts?counter=%06d\n", quality, (counter+i)%6, counter+i)

	}

	// Unlike the Matrix, not everything that has a beginning has an end!
	// text += "\n#EXT-X-ENDLIST"
	return response
}

// timekeeper increments the global counter every 2 seconds
// to simulate live streaming behavior
func timekeeper(stop <-chan struct{}) {
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			elapsed := time.Since(initialTime)
			slice := 2 * time.Second

			if elapsed >= slice {
				increment := int(elapsed / slice)
				counter += increment
				initialTime = initialTime.Add(time.Duration(increment) * slice)
			}

		case <-stop:
			return
		}
	}
}
