# 센서 퀘스트 (rayban-display-web-app-test)

Meta Ray-Ban Display 웹 앱에서 쓸 수 있는 기능을 미니게임 8개로 테스트합니다. 빌드 과정과 외부 라이브러리가 없는 정적 웹 앱입니다.

**웹 앱 주소:** https://youjinjjj.github.io/rayban-display-web-app-test/

| 게임 | 테스트하는 기능 | API |
| --- | --- | --- |
| 시선 사냥 | 머리 방향, 가속도 | `DeviceOrientationEvent`, `DeviceMotionEvent` |
| 목소리 로켓 | 마이크 | `getUserMedia({audio})`, Web Audio |
| 색깔 사냥 | 카메라 | `getUserMedia({video})` |
| 걸음 탐험 | 위치 | `navigator.geolocation` |
| 손목 금고 | Neural Band 손목 회전 | `RelativeOrientationSensor` (`emg-wrist`) |
| 별자리 잇기 | 드래그 | Pointer Events (`drag.html`) |
| 메아리 | 방향 입력, 음성 출력 | `keydown`, `speechSynthesis` |
| 암호 해독 | 글자 입력 | 시스템 입력창 |

배터리와 저장소는 앱을 열면 자동으로 확인합니다. **테스트 결과 보기**에서 13개 항목의 상태와 오류 이름을 볼 수 있습니다. 방향키로 대신 플레이해도 센서 신호가 없으면 "정상"으로 표시하지 않습니다. 음성은 앱이 소리를 확인할 수 없어서, 메아리를 시작할 때 영어와 한국어가 각각 들렸는지 묻습니다.

## 안경에서 실행

1. 안경 v131 이상, Neural Band(손목 테스트용), 최신 Meta AI 앱을 준비합니다.
2. Wearables Developer Center에서 본인 또는 사업자 인증을 마치고, 안경에서 쓰는 Meta 계정을 연결합니다. **인증된 Developer Mode가 아니면 카메라와 마이크는 권한 창도 뜨지 않습니다.**
3. Meta AI 앱에서 Settings > App Info의 버전 번호를 5번 눌러 Developer Mode를 켭니다.
4. App Settings > Apps > Web Apps > Connect Web App에 배포된 HTTPS 주소를 넣습니다. 주소 끝의 `/`를 빼면 아이콘을 찾지 못합니다.

이 배포 주소로 추가한 앱의 카메라와 마이크는 개발 테스트용입니다. 다른 사람이 같은 주소를 추가해도 동작하지 않습니다.

## 카메라나 마이크의 권한 창이 안 뜰 때

Developer Center의 Capabilities는 배포용 버전에 기록되는 설정입니다. 주소로 추가한 앱은 그것만으로 카메라와 마이크를 쓸 수 없고, 인증된 Developer Mode가 켜져 있어야 합니다. 머리 방향과 손목 센서에는 이 조건이 없어서 따로 동작합니다.

1. **안경 소프트웨어:** Meta AI 앱 > Devices > 톱니바퀴 > General > About > Release Version이 v131 이상인지 봅니다.
2. **본인 인증과 계정 연결:** Developer Center 설정 > Members에서 내 행의 Meta account가 **Connected**인지 봅니다. **Connect**가 보이면 눌러서 안경에 쓰는 Meta 계정을 연결합니다. 본인 인증이 끝나야 연결할 수 있습니다.
3. **Developer Mode:** Meta AI 앱 > Settings > App Info에서 켜져 있는지 봅니다.
4. 안경에서 앱을 다시 시작하고 게임을 다시 실행합니다.

| 결과에 나온 이름 | 뜻 |
| --- | --- |
| `NotFoundError` | 이 앱에 카메라나 마이크가 열려 있지 않습니다. 위 순서대로 확인합니다. |
| `NotAllowedError` | 권한이 거부됐습니다. 안경의 앱 메뉴에서 Permissions를 확인합니다. |
| `NotReadableError` | 다른 앱이나 통화가 쓰고 있을 수 있습니다. |

## 로컬 실행

```
python -m http.server 8080
node --test
```

## 개인정보

영상, 소리, 위치, 입력한 글자는 기기 안에서만 처리하고 전송하지 않습니다. `localStorage`에는 항목별 상태와 별 개수, 위치 오차 같은 요약만 저장합니다.
