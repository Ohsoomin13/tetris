# Tetris

Python 3.12 + uv가 제공하는 간단한 정적 파일 서버와 캔버스 기반 SPA 테트리스입니다.

## 실행

```bash
cd /home/ohsoomin/prj/tetris
uv run tetris
```

브라우저에서 http://localhost:8000 에 접속하세요. 기본 서버 포트는 8000입니다.

## 테스트

```bash
uv run python -m unittest discover -s tests -v
node tests/game_smoke.cjs
```

`game_smoke.cjs`는 Node.js 기본 모듈만 사용하는 키보드 동시 입력 스모크 테스트입니다.

## 조작

- ← / →: 좌우 이동
- ↓: 소프트 드롭
- ↑ (또는 W/X): 회전
- Space: 하드 드롭
- C / Shift: 홀드
- P / Esc: 일시정지 및 계속
