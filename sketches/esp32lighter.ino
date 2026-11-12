#include <WiFi.h>
#include <esp_now.h>

#define RELAY_PIN 21
#define LED_PIN   2        
#define FIRE_TIME 1000     

typedef struct {
  bool fire;
} message_t;

message_t msg;

bool firing = false;
unsigned long fireStart = 0;

void onReceive(const esp_now_recv_info_t *info, const uint8_t *data, int len) {
  memcpy(&msg, data, sizeof(msg));

  if (msg.fire && !firing) {
    digitalWrite(RELAY_PIN, LOW);   
    digitalWrite(LED_PIN, HIGH);   
    fireStart = millis();
    firing = true;
  }
}

void setup() {
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);

  digitalWrite(RELAY_PIN, HIGH);  
  digitalWrite(LED_PIN, LOW);

  WiFi.mode(WIFI_STA);
  esp_now_init();
  esp_now_register_recv_cb(onReceive);
}

void loop() {
  if (firing && millis() - fireStart > FIRE_TIME) {
    digitalWrite(RELAY_PIN, HIGH); 
    digitalWrite(LED_PIN, LOW);    // 
    firing = false;
  }
}
