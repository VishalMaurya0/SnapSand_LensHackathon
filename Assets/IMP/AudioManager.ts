@component
export class AudioManager extends BaseScriptComponent {

    @input combo: AudioTrackAsset;
    @input clear: AudioTrackAsset;
    @input sandFall: AudioTrackAsset;
    @input gameOver: AudioTrackAsset;

    gameOverAudio: AudioComponent;


    comboAudios: AudioComponent[] = [];
    clearAudios: AudioComponent[] = [];
    sandAudios: AudioComponent[] = [];

    comboIndex = 0;
    clearIndex = 0;
    sandIndex = 0;

    onAwake() {
        const obj = this.getSceneObject();

        // 🔊 CLEAR pool
        for (let i = 0; i < 8; i++) {
            const a = obj.createComponent("Component.AudioComponent");
            a.audioTrack = this.clear;
            this.clearAudios.push(a);
        }

        // 🏖️ SAND FALL pool
        for (let i = 0; i < 8; i++) {
            const b = obj.createComponent("Component.AudioComponent");
            b.audioTrack = this.sandFall;
            this.sandAudios.push(b);
        }

        // ⭐ COMBO pool
        for (let i = 0; i < 6; i++) {
            const c = obj.createComponent("Component.AudioComponent");
            c.audioTrack = this.combo;
            this.comboAudios.push(c);
        }

        // 💀 GAME OVER (single)
        this.gameOverAudio = obj.createComponent("Component.AudioComponent");
        this.gameOverAudio.audioTrack = this.gameOver;

        (global as any).AudioManager = this;

        // this.playCombo(7);
    }


    playCombo(n: number) {
        if (n <= 0) return;

        let count = 0;
        const totalTime = 1;
        const interval = totalTime/n;

        const event = this.createEvent("DelayedCallbackEvent");

        event.bind(() => {
            const a = this.comboAudios[this.comboIndex];

            a.volume = 0.7 + Math.random() * 0.3;
            a.play(1);

            this.comboIndex = (this.comboIndex + 1) % this.comboAudios.length;

            count++;
            if (count < n) {
                event.reset(interval);
            }
        });

        event.reset(0);
    }



    playClear() {
        const a = this.clearAudios[this.clearIndex];
        a.volume = 0.7 + Math.random() * 0.15;
        a.play(1);

        this.clearIndex = (this.clearIndex + 1) % this.clearAudios.length;
    }

    playSand() {
        const a = this.sandAudios[this.sandIndex];
        a.volume = 0.1 + Math.random() * 0.7;
        a.play(1);

        this.sandIndex = (this.sandIndex + 1) % this.sandAudios.length;
    }

    playGameOver() {
        this.gameOverAudio.volume = 1.0;
        this.gameOverAudio.play(1);
    }

}
