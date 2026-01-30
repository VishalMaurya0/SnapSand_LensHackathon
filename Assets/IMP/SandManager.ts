@component
export class SandManager extends BaseScriptComponent {
    ///Head movement
    // @input
    @input Leaderboard: any;
    // private leaderboard: any;
    @input
    headBinding: SceneObject;
    @input
    sensitivity: number = 3.0;
    @input
    scoreText: Text;
    @input
    gameOverText: Text;
    @input
    comboText: Text;
    @input
    startPanel: Image;
    @input
    lineImage: Image;
    @input
    comboLine: Image;

    //gameover stats
    @input
    TotalComboText: Text;
    @input
    LineClearedText: Text;

    moveTimer: number = 0;
    moveDelay: number = 0.1;
    sandFallAudioTime = 0.02;
    lineClearCheckTime: number = 0.5;
    textureUpdateTimer: number = 0;
    textureUpdateInterval: number = 1/30; // ~60 FPS
    startTimer: number = -1;


    score: number = 0;
    combo: number = 0;
    maxCombo: number = 0;
    totalCombos: number = 0;
    LineCleared: number = 0;
    comboTime: number = 15;
    gameOver: boolean = false;

    
    width: number = 86;
    height: number = 150;
    BLOCK_SIZE: number = 7;
    blockSpawnHeight: number = 5;
    gameOverLine: number = 115;
    // gameOverLine: number = 15;

    currentBlock: Block | null = null;
    noOfBlocks: number = 0;


    blockSpeedInverse: number = 0.005;
    globalCellVisitID: number = 0;
    recheckStability: boolean = false;
    clearLine: boolean = false;
    lineClearTime: number = 0.1;
    nearGameOver: boolean = false;
    start: boolean = false;

    
    targetGridX: number | null = null;
    touchSpeed: number = 5;


    grid: Grid;
    @input
    targetImage: Image;
    generatedTexture: Texture;
    
    pixelData: Uint8Array;
    textureProvider: ProceduralTextureProvider;
    
    // Timer to spawn blocks automatically
    spawnTimer: number = 0;
    spawnInterval: number = 40; // Spawn every 60 frames (approx 2 seconds)
    
    // Cached values for performance
    private tetrisShapeKeys: string[] = Object.keys(TETRIS_SHAPES);
    private colorRGB: { [key: number]: [number, number, number] } = {
        [Color.Red]: [235, 60, 60],
        [Color.Green]: [60, 235, 60],
        [Color.Blue]: [60, 60, 235],
        [Color.Yellow]: [235, 235, 60],
        // [Color.Grey]: [150, 150, 150]
    };
    
    maxYatX: number[] = [];
    
    onAwake() {
        this.grid = new Grid(this.width, this.height);
        
        // this.leaderboard = this.leaderboardObject.getComponent("LeaderboardComponent" as any);

        if (!this.Leaderboard) {
            print("ERROR: LeaderboardComponent not found on object");
        } else {
            print("Leaderboard ready");
        }

        
        // this.MarkGameOverLine();
        this.gameOverText.enabled = false;
        this.comboText.enabled = false;

        // 1. Create Texture
        this.generatedTexture = ProceduralTextureProvider.createWithFormat(
            this.width, 
            this.height, 
            TextureFormat.RGBA8Unorm
        );
        this.textureProvider = this.generatedTexture.control as ProceduralTextureProvider;
        this.pixelData = new Uint8Array(this.width * this.height * 4);
        
        // 2. CONNECT TO IMAGE
        if (this.targetImage) {
            
            // TRY ALL COMMON NAMES MANUALLY (Since getNames failed)
            const pass = this.targetImage.mainPass;
            
            try { pass.baseTex = this.generatedTexture; } catch(e) {}
            try { pass.samplers["baseTex"] = this.generatedTexture; } catch(e) {}
            try { pass.samplers["Texture"] = this.generatedTexture; } catch(e) {}
            try { pass.samplers["baseColor"] = this.generatedTexture; } catch(e) {}
            
            
        } else {
            print("ERROR: Target Image is EMPTY!");
        }
        
        this.createEvent("UpdateEvent").bind(this.onUpdate.bind(this));
       
        
        this.createEvent("TouchStartEvent").bind((e) => {
            const touchX = e.getTouchPosition().x;
            if (!this.start)
            {
                this.startTimer = 0;
                let obj = this.startPanel.getSceneObject();
                obj.getChild(0).getComponent("Text").text = "Starting...";
                // obj.getTransform().setLocalScale(new vec3(1.1,1.1,1.1));
                // child.destroy();
                // this.SpawnTetrisBlock();
            }

            if (this.gameOver) return;
            // normalize 0–1
            // const nx = touchX / global.scene.getViewportSize().x;

            // convert to grid column
            this.targetGridX = Math.floor(touchX * this.width);
        });


        this.createEvent("TouchMoveEvent").bind((e) => {
            const touchX = e.getTouchPosition().x;

            // normalize 0–1
            // const nx = touchX / screen.width;

            // convert to grid column
            this.targetGridX = Math.floor(touchX * this.width);
        });



        this.createEvent("TouchEndEvent").bind(() => {
            this.targetGridX = null;
        });

    }



    // MarkGameOverLine()
    // {
    //     const y = this.gameOverLine;

    //     for (let x = 0; x < this.width; x++) {
    //         const cell = this.grid.cells[x][y];
    //         if (cell.value !== 1)
    //         cell.isGameOverLine = true;
    //     }
    // }
    
    
    
    
    
    
    blockSpeedTimer: number = 0;
    lineClearCheckTimer: number = 0;
    lineClearTimer: number = 1;
    blinkAnimTimer: number = 0;
    sandFallAudioTimer: number = 0;
    onUpdate() 
    {
        const dt = getDeltaTime();


        if (this.startTimer >= 0)
            this.startTimer += dt;
        if (this.startTimer > 1.5)
        {
            this.startTimer = -1;
            this.start = true;
            let child = this.startPanel.getSceneObject();
            child.destroy();
            this.SpawnTetrisBlock();

        }



        if (this.gameOver || !this.start) return;

        
        this.blockSpeedTimer -= dt;
        this.lineClearCheckTimer -= dt;
        this.sandFallAudioTimer -= dt;
        this.textureUpdateTimer -= dt;


        if (this.blockSpeedTimer <= 0)
        {
            this.blockSpeedTimer = this.blockSpeedInverse;
            this.UpdateBlockMovement();
            // this.UpdateBlockMovement();
            // this.UpdateBlockMovement();
        }

        if (this.lineClearCheckTimer <= 0)
        {
            this.lineClearCheckTimer = this.lineClearCheckTime;
            this.CheckLineClear();
        }

        if (this.clearLine)
        {
            this.lineClearTimer -= dt;
            if (this.lineClearTimer <= 0)
            {
                this.lineClearTimer = this.lineClearTime;
                this.ClearLine();
                this.clearLine = false;
            }
        }
        if (this.textureUpdateTimer <= 0) {
            this.textureUpdateTimer = this.textureUpdateInterval;
            this.DrawGridToTexture();
        }

        // this.UpdateHeadInput()
        // this.TouchInputUpdate();
        this.UpdateTargetTouchMovement();

        // Reset Move flag, set cells stable if needed, lineclaer connections update
        // this.SetCellPropertyAndStabilityCheck();

        this.UpdateSandGravity(this.grid, 4);
        // this.UpdateSandGravity(this.grid, false);
        // this.UpdateSandGravity(this.grid, false);
        // this.UpdateSandGravity(this.grid, true);
        // this.UpdateSandGravity(this.grid, false);
        // this.UpdateSandGravity(this.grid, true);
        // this.UpdateSandGravity(this.grid, false);
        // this.UpdateSandGravity(this.grid, false);
        this.DrawUI();

        // this.spawnTimer++;
        // if(this.spawnTimer > this.spawnInterval) {
        //     this.SpawnTetrisBlock();
        //     this.spawnTimer = 0;
        // }
        if (this.comboTimer > 0) {
            this.comboTimer -= dt;
        }


        this.ClearAnimation();
        this.UpdateComboAnimation();
        this.UpdateComboLineUI();


        if (this.nearGameOver)
        {
            this.blinkAnimTimer += dt;
            if (this.blinkAnimTimer > 5)
            {
                this.nearGameOver = false;
                this.blinkAnimTimer = 0;
            }
        }
        // this.CheckGameOver();
    }


    // CheckLineClear()
    // {
    //     const width = this.width;
    //     const height = this.height;
    //     for (let x = 0; x < width; x++) {
    //         const col = this.grid.cells[x];
    //         for (let y = 0; y < height; y++) {
    //             const cell = col[y];
    //             if (cell.value === 1 && cell.leftConnected && cell.rightConnected) {
    //                 cell.breakable = true;
    //                 this.clearLine = true;
    //             }
    //         }
    //     }
    // }

    CheckLineClear()
    {
        const width = this.width;
        const height = this.height;

        this.clearLine = false;
        this.globalCellVisitID++;
        // this.grid.resetVisitedFlag();

        for (let x = 0; x < width; x++) {
            for (let y = 0; y < height; y++) {

                const start = this.grid.cells[x][y];
                if (start.value !== 1 || start.visitedID == this.globalCellVisitID) continue;
                if (start.x !== 0 && start.x !== width - 1) continue;


                const color = start.color;
                let touchesLeft = false;
                let touchesRight = false;

                const stack: Sand[] = [start];
                const breakIt: Sand[] = [];

                while (stack.length > 0) {
                    const cell = stack.pop()!;
                    if (cell.visitedID == this.globalCellVisitID) continue;

                    cell.visitedID = this.globalCellVisitID;
                    breakIt.push(cell);

                    if (cell.x === 0) touchesLeft = true;
                    if (cell.x === width - 1) touchesRight = true;

                    const neighbors = [
                        this.grid.getCell(cell.x - 1, cell.y),
                        this.grid.getCell(cell.x + 1, cell.y),
                        this.grid.getCell(cell.x, cell.y - 1),
                        this.grid.getCell(cell.x, cell.y + 1),
                    ];

                    for (const n of neighbors) {
                        if (
                            n &&
                            !(n.visitedID == this.globalCellVisitID) &&
                            n.value === 1 &&
                            n.color === color
                        ) {
                            stack.push(n);
                        }
                    }
                }

                let flag = false;
                if (touchesLeft && touchesRight) {
                    for (const cell of breakIt) {
                        if (cell.isBreaking) flag = true;
                        
                        cell.breakable = true;
                    }
                    if (!flag) {
                        this.clearLine = true;
                    }
                }
            }
        }
    }


    breakPerFrame: number = 45; 
    cachedBreakableCells: Sand[] = [];
    ClearAnimation()
    {
        const count = Math.min(
            this.breakPerFrame + this.combo * 2,
            this.cachedBreakableCells.length
            );


        for (let i = 0; i < count; i++) {
            const cell = this.cachedBreakableCells.pop();
            if (!cell) break;

            cell.value = 0;
            cell.breakable = false;
            cell.stable = false;
            cell.leftConnected = false;
            cell.rightConnected = false;
            cell.blockID = 0;
            cell.isBreaking = false;
            cell.textureRedraw = true;

            this.score++;
            this.scoreText.text = "Score: " + this.score;
            this.recheckStability = true;

        if (i == 0)
            (global as any).AudioManager.playClear();
        
        }
    }

    comboTimer: number = 0;
    ClearLine()
    {
        const width = this.width;
        const height = this.height;
        if (this.clearLine) {
            for (let x = 0; x < width; x++) {
                const col = this.grid.cells[x];
                for (let y = 0; y < height; y++) {
                    const cell = col[y];
                    if (cell.breakable && !cell.isBreaking) {
                        this.cachedBreakableCells.push(cell);
                        cell.isBreaking = true;
                    }else if (cell.breakable && cell.isBreaking)
                    {
                        continue;
                    }
                }
            }
        }

        this.LineCleared++;
        
        
        if (this.comboTimer > 0) {
            this.combo++;
            this.totalCombos++;
            print("Combo added to: " + this.combo);
            (global as any).AudioManager.playCombo(this.combo);
        } else {
            this.combo = 1;
            print("Combo reset");
        }
        if (this.combo > this.maxCombo) {
            this.maxCombo = this.combo - 1;
        }

        this.score += Math.pow(2, this.combo) * 1000;
        this.comboTimer = this.comboTime;

        this.comboLineVisible = true;
        this.comboLinePunch = Math.min(0.25 + this.combo * 0.08, 0.8);
        this.comboLineAnimTime = 0;


        
        this.StartComboAnimation();
    }


    // Call this inside your onUpdate() function
    UpdateHeadInput() {
        if (!this.headBinding || !this.currentBlock) return;

        // Update timer
        this.moveTimer += getDeltaTime();
        if (this.moveTimer < this.moveDelay) return;

        // Get the Head's Transform
        const transform = this.headBinding.getTransform();
        const headX = transform.getLocalPosition().x;

        // Check Thresholds
        // Note: In Lens Studio, X > 0 is usually Left (from camera view) 
        // and X < 0 is Right, but test this as it might be mirrored!
        
        let moveDir = 0;

        if (headX > this.sensitivity) {
            moveDir = 1;  // Move Right
        } else if (headX < -this.sensitivity) {
            moveDir = -1; // Move Left
        }

        if (moveDir !== 0) {
            // Check if we can move in that direction
            // We reuse the logic from your MoveCell check, but for the whole block
            if (this.CanMoveSide(moveDir)) {
                this.MoveBlockHorizontal(moveDir);
                this.moveTimer = 0; // Reset timer
            }
        }
    }

    UpdateTargetTouchMovement() {
        if (!this.currentBlock || this.targetGridX === null) return;

        let till = Math.floor(this.targetGridX);
        
        let t = this.touchSpeed;
        while (t--){
            const blockX = this.currentBlock.iterator + 10; // or block center X
            if (blockX < till) {
                this.MoveBlockHorizontal(1);
            }
            else if (blockX > till) {
                this.MoveBlockHorizontal(-1);
            }else
                break;
        }
    }


    // Helper to move the whole block
    MoveBlockHorizontal(dir: number) {
        if (!this.currentBlock) return;
        if (!this.currentBlock.rigid) return;
        
        // Sort based on direction to prevent self-collision
        // If moving Right (1), move Right-most pixels first
        // If moving Left (-1), move Left-most pixels first
        const sortedCells = [...this.currentBlock.cells].sort((a, b) => {
            return (dir > 0) ? (b.x - a.x) : (a.x - b.x);
        });

        
        for (const cell of sortedCells) {
            if (cell.x + dir < 0 || cell.x + dir >= this.width) {
                return;
            }
            
            this.MoveCell(this.grid, cell.x, cell.y, dir, 0);
            
            // Update the block's internal tracking map (xthTop)
            // Note: This part is tricky because keys change. 
            // It might be easier to rebuild xthTop after the whole move.
        }

        this.currentBlock.iterator += dir;
        
        // Rebuild xthTop map for the block since X coordinates changed
        // this.currentBlock.xthTop.clear();
        // for(const cell of this.currentBlock.cells) {
        //     // (Re-add logic to find the lowest Y for every X)
        //      if (!this.currentBlock.xthTop.has(cell.x)) {
        //         this.currentBlock.xthTop.set(cell.x, cell.y);
        //     } else {
        //         const existing = this.currentBlock.xthTop.get(cell.x);
        //         if (existing !== undefined && cell.y < existing) {
        //              this.currentBlock.xthTop.set(cell.x, cell.y);
        //         }
        //     }
        // }
    }

    CanMoveSide(dir: number): boolean {
        if (!this.currentBlock) return false;
        for (const cell of this.currentBlock.cells) {
            const targetX = cell.x + dir;
            // 1. Check Grid Bounds
            if (targetX < 0 || targetX >= this.width) return false;
            
            // 2. Check Collision
            const targetCell = this.grid.cells[targetX][cell.y];
            if (targetCell.value === 1 && targetCell.blockID !== this.currentBlock.id) {
                return false;
            }
        }
        return true;
    }

    UpdateBlockMovement() {
        if (!this.currentBlock) return;

        // 1. Check if the WHOLE block can move down 1 step
        if (this.CanBlockMove(this.currentBlock)) {
            
            const sortedCells = this.currentBlock.cells;

            // 3. Move every cell down by 1
            for (const cell of sortedCells) {
                // Move (0, -1) means: No change in X, Down 1 in Y
                this.MoveCell(this.grid, cell.x, cell.y, 0, -1);
                
                // Update the 'xthTop' logic if you really need it (though it might be redundant now)
                if (this.currentBlock.xthTop.has(cell.x)) {
                    this.currentBlock.xthTop.set(cell.x, this.currentBlock.xthTop.get(cell.x)! - 1);
                }
            }
        } 
        else {
            // 4. Block cannot move (hit floor or sand) -> Solidify
            this.RemoveCurrentBlockRigidity(); 
        }
    }


    


    skippedFrames = 0;
    UpdateSandGravity(grid: Grid, down: number)
    {
        const HelperGravity = (x: number, y: number, col: Sand[], width: number, cell: Sand, down: number) => {
            
            const yMinus1 = y - 1;
            const below = (yMinus1 >= 0) ? col[yMinus1] : null;

                // fall straight down
                let targetY = y;
                let steps = down;

                while (steps > 0) {
                    const nextY = targetY - 1;
                    if (nextY < 0) break;
                    if (col[nextY].value !== 0) break;

                    targetY = nextY;
                    steps--;
                }

                let dy = targetY - y;
                if (below && below.value === 0) {
                    this.MoveCell(this.grid, x, y, 0, dy);
                    // col[yMinus1].moved = true; 
                    this.UpdateTop(this.grid, x, y);
                    return;
                }

            // Direct array access for diagonal checks
            const xMinus1 = x - 1;
            const xPlus1 = x + 1;
            const leftCol = (xMinus1 >= 0) ? this.grid.cells[xMinus1] : null;
            const rightCol = (xPlus1 < width) ? this.grid.cells[xPlus1] : null;
            
            const downLeft = (leftCol && yMinus1 >= 0) ? leftCol[yMinus1] : null;
            const downRight = (rightCol && yMinus1 >= 0) ? rightCol[yMinus1] : null;

            const canLeft = downLeft && downLeft.value === 0;
            const canRight = downRight && downRight.value === 0;

            if (canLeft || canRight) {
                if (canLeft && canRight)
                {
                    if (Math.random() > 0.5)
                        this.MoveCell(this.grid, x, y, -1, -1);
                    else
                        this.MoveCell(this.grid, x, y, 1, -1);
                }
                if (canLeft) {
                    this.MoveCell(this.grid, x, y, -1, -1);
                }
                else if (canRight) {
                    this.MoveCell(this.grid, x, y, 1, -1);
                }
                // this.UpdateTop(this.grid, x, y);
                if (this.sandFallAudioTimer < 0){
                    (global as any).AudioManager.playSand();
                    this.sandFallAudioTimer = this.sandFallAudioTime + Math.random() * 0.07;
                }
            }

        }


        if (this.skippedFrames >= 0)
        {
            this.skippedFrames = 0;

            const width = this.width;
            const height = this.height;
            // const width = this.currentBlock?.shape.matrix[0].length * this.BLOCK_SIZE;
            // const height = this.currentBlock?.shape.matrix.length * this.BLOCK_SIZE;
            const iterator = this.currentBlock?.iterator || 0;

            for (let x = 0; x < width; x++) {
                const col = this.grid.cells[x];
                for (let y = 0; y < height; y++) {
                    const cell = col[y];
                    // ====reset moved flag
                    cell.moved = false;
                    


                    // ====stability check
                    if (!this.recheckStability && cell.stable) continue;
                    if (cell.value === 0){ cell.stable = false; continue;}
                    if (y === 0)
                    {
                        cell.stable = true;
                    }

                    //after removing stable cells
                    // cell.leftConnected = false; 
                    // cell.rightConnected = false;
                    // cell.breakable = false;



                    if (cell.value === 1) 
                    {
                        const yMinus1 = y - 1;
                        const below = (yMinus1 >= 0) ? col[yMinus1] : null;
                        const top = (y + 1 < height) ? col[y + 1] : null;
                        const leftCol = (x > 0) ? grid.cells[x - 1] : null;
                        const rightCol = (x < width - 1) ? grid.cells[x + 1] : null;
                        

                        // =====LineClear Connection stablishing
                        // if (cell.x <= 0 && cell.leftConnected == false){
                        //     cell.leftConnected = true;
                        //     // this.SetLineClearConnection(cell, true);
                        // }
                        // else if (cell.x >= width - 1 && cell.rightConnected == false){
                        //     cell.rightConnected = true;
                        //     // this.SetLineClearConnection(cell, false);
                        // }

                        // if (cell.leftConnected == false)
                        // {
                        //     if (below?.leftConnected || leftCol?.[y]?.leftConnected || rightCol?.[y]?.leftConnected || top?.leftConnected)
                        //     cell.leftConnected = true;
                        // }
                        // if (cell.rightConnected == false)
                        // {
                        //     if (below?.rightConnected || leftCol?.[y]?.rightConnected || rightCol?.[y]?.rightConnected || top?.rightConnected)
                        //     cell.rightConnected = true;
                        // }



                        // ========Check and set stable
                        if (below?.value === 1 && below.stable &&
                            leftCol?.[yMinus1]?.value === 1 && leftCol?.[yMinus1]?.stable &&
                            rightCol?.[yMinus1]?.value === 1 && rightCol?.[yMinus1]?.stable)
                        {
                            cell.stable = true;
                            this.maxYatX[x] = y;
                            continue;
                        }


                    }

                    cell.stable = false;
                }
            }
            


            for (let x = width - 1; x > iterator; x--) {
                if (iterator > this.width) continue;
                const col = this.grid.cells[x];
                for (let y = height - 1; y >= 0; y--) {
                    const cell = col[y];

                    if (cell.stable) continue;
                    if (cell.rigid) continue;

                    if (cell.value === 1 && !cell.moved) {
                        HelperGravity(x, y, col, width, cell, down);
                    }
                }
            }

            for (let x = 0; x <= iterator; x++) {
                if (iterator > this.width) continue;
                const col = this.grid.cells[x];
                for (let y = height - 1; y >= 0; y--) {
                    const cell = col[y];

                    if (cell.stable) continue;
                    if (cell.rigid) continue;

                    if (cell.value === 1 && !cell.moved) {
                        HelperGravity(x, y, col, width, cell, down);
                    }
                }
            }
        }
        else
        {
            this.skippedFrames ++;
            return;
        }
    }

    // SetLineClearConnection(cell: Sand, leftConnection: boolean)
    // {
    //     const color = cell.color;
    //     const grid = this.grid;
    //     const x = cell.x;
    //     const y = cell.y;

    //     const leftCell = grid.cells[x - 1]?.[y];
    //     const rightCell = grid.cells[x + 1]?.[y];
    //     const topCell = grid.cells[x]?.[y + 1];
    //     const bottomCell = grid.cells[x]?.[y - 1];

    //     const CheckSimilarness = (otherCell: Sand | undefined) =>
    //     {
    //         if (otherCell?.color === color && otherCell?.value === 1)
    //         {                
    //             if (leftConnection)
    //                 cell.leftConnected = true;
    //             else
    //                 cell.rightConnected = true;

    //             this.SetLineClearConnection(otherCell, leftConnection);
    //         }
    //     }

    //     CheckSimilarness(leftCell);
    //     CheckSimilarness(rightCell);
    //     CheckSimilarness(topCell);
    //     CheckSimilarness(bottomCell);
    // }

    // DrawGridToTexture() {
    //     if (!this.textureProvider) return;

    //     // Reset buffer (clear to transparent or black)
    //     this.pixelData.fill(0);

    //     // Iterate through grid and update pixelData
    //     // Use cached column references and color lookup for better performance
    //     for (let x = 0; x < this.width; x++) {
    //         const col = this.grid.cells[x];
    //         for (let y = 0; y < this.height; y++) {
    //             const cell = col[y];
    //             if (cell.value === 1) {
    //                 const index = (y * this.width + x) * 4;
                    
    //                 // Use cached color lookup instead of switch statement
    //                 const rgb = this.colorRGB[cell.color] || [255, 255, 255];

    //                 this.pixelData[index + 0] = rgb[0];   // R
    //                 this.pixelData[index + 1] = rgb[1];   // G
    //                 this.pixelData[index + 2] = rgb[2];   // B
    //                 this.pixelData[index + 3] = 255;      // Alpha
    //             }
    //         }
    //     }

    //     // Upload the bytes to the GPU
    //     this.textureProvider.setPixels(0, 0, this.width, this.height, this.pixelData);
    // }


    DrawUI()
    {
    }



    MoveCell(grid: Grid, x: number, y: number, changeX: number, changeY: number) {
        
        const newX = x + changeX;
        const newY = y + changeY;

        if (
            newX < 0 ||
            newY < 0 ||
            newX >= grid.cells.length ||
            newY >= grid.cells[0].length
        ) {
            return;
        }

        const fromCell = grid.cells[x][y];
        const toCell = grid.cells[newX][newY];

        if (toCell.value !== 0) return;
        // toCell.color = Color.Grey;
        // toCell.moved = false;

        fromCell.x = newX;
        fromCell.y = newY;
        fromCell.textureRedraw = true;
        
        toCell.x = x;
        toCell.y = y;
        toCell.textureRedraw = true;

        
        grid.cells[newX][newY] = fromCell;
        grid.cells[x][y] = toCell;
        grid.cells[x][y].value = 0;
        grid.cells[x][y].moved = false;
        grid.cells[newX][newY].moved = true;
        // grid.cells[newX][newY].isGameOverLine = false;
        
        // if (toCell.isGameOverLine) 
        // {
            // toCell.isGameOverLine = false;
            // this.MarkGameOverLine();
        // }
    }

    UpdateTop(grid: Grid, x: number, Y: number)
    {
        // Direct array access instead of getCell() for performance
        if (x < 0 || x >= grid.cells.length || Y + 1 >= grid.cells[0].length) return;
        
        const col = grid.cells[x];
        const id = col[Y + 1]?.blockID;
        if (id === undefined) return;
        
        const maxY = Math.min(30 + Y, grid.cells[0].length);
        
        for (let y = Y; y < maxY; y++) {
            const cell = col[y];

            // 1. Check if there is sand at this position
            if (cell && cell.value === 1) {
                
                if ((id != cell.blockID)) continue;
                // 2. Check the cell directly below using direct access
                const yMinus1 = y - 1;
                const below = (yMinus1 >= 0) ? col[yMinus1] : null;

                // 3. Update to down ONLY if space is there (value is 0)
                if (below && below.value === 0) {
                    this.MoveCell(grid, x, y, 0, -1);
                }
            }
        }
    }

    RemoveRigidity(grid: Grid, id: number)
    {
        // Use direct access and cache column references for better performance
        const width = grid.cells.length;
        const height = grid.cells[0].length;
        
        for (let x = 0; x < width; x++) {
            const col = grid.cells[x];
            for (let y = 0; y < height; y++) {
                const cell = col[y];

                if (cell.value === 1 && cell.blockID === id) {
                    cell.rigid = false;
                }
            }
        }
    }

    RemoveCurrentBlockRigidity() {
        if (!this.currentBlock) return;
        this.currentBlock.rigid = false;

        const width = this.currentBlock.cells.length;
        const id = this.currentBlock.id;
        
        for (let x = 0; x < width; x++) {
            const cell = this.currentBlock.cells[x];
            if (cell.value === 1 && cell.blockID === id) {
                cell.rigid = false;

                if (cell.y > this.gameOverLine)
                    this.TriggerGameOver();

                if (this.gameOverLine - cell.y <= 30)
                    this.nearGameOver = true;
            }
        }

        this.SpawnTetrisBlock();
    }
    

    CanBlockMove(block: Block): boolean {
        for (let cell of block.cells) {
            let myX = cell.x;
            let myY = cell.y;
            
            let cellBelow = this.grid.getCell(myX, myY - 1);
            if (cellBelow && cellBelow.value === 1 && cellBelow.blockID !== block.id) {
                block.iterator = myX;
                return false;
            }
            if (cellBelow === null) {
                block.iterator = myX;
                return false;
            }
        }
        return true;
    }

    SpawnTetrisBlock() {
        const id = this.noOfBlocks++;

        // Use cached keys instead of Object.keys() every time
        const randomKey = this.tetrisShapeKeys[Math.floor(Math.random() * this.tetrisShapeKeys.length)];
        const shapeData = TETRIS_SHAPES[randomKey];
        const possibleColors = [Color.Red, Color.Blue, Color.Green, Color.Yellow];
        const shapeColor = possibleColors[Math.floor(Math.random() * possibleColors.length)];
        const matrix = shapeData.matrix;

        // Calculate size in pixels
        const shapeWidthPx = matrix[0].length * this.BLOCK_SIZE;
        const shapeHeightPx = matrix.length * this.BLOCK_SIZE;

        // Center the spawn
        const startX = Math.floor(this.width / 2) - Math.floor(shapeWidthPx / 2);
        // const startY = this.height - shapeHeightPx; 
        const startY = this.height - this.blockSpawnHeight; 
        
        const block = new Block(id, shapeData);

        // Loop through Matrix
        for (let row = 0; row < matrix.length; row++) {
            for (let col = 0; col < matrix[row].length; col++) {
                
                // If this part of the shape exists...
                if (matrix[row][col] === 1) {
                    
                    // ... Fill a 20x20 chunk of sand!
                    for(let bx = 0; bx < this.BLOCK_SIZE; bx++) {
                        for(let by = 0; by < this.BLOCK_SIZE; by++) {
                            
                            const gridX = startX + (col * this.BLOCK_SIZE) + bx;
                            const gridY = startY - (row * this.BLOCK_SIZE) - by; 

                            if (gridX >= 0 && gridX < this.width && gridY >= 0 && gridY < this.height) {
                                const cell = this.grid.cells[gridX][gridY];
                                cell.value = 1;
                                block.cells.push(cell);
                                cell.color = shapeColor;
                                cell.rigid = true;
                                cell.blockID = id;
                            }
                            
                            if (block.xthTop.has(gridX) === false) {
                                block.xthTop.set(gridX, gridY);
                            }else
                            {
                                const existingY = block.xthTop.get(gridX);
                                if (existingY && existingY < gridY) {
                                    block.xthTop.set(gridX, gridY);
                                }
                            }
                        }
                    }
                }
            }
        }

        this.currentBlock = block;
        this.blockSpeedTimer = this.blockSpeedInverse;
        const sortedCells = [...this.currentBlock.cells].sort((a, b) => a.y - b.y);
        this.currentBlock.cells = sortedCells;
        this.currentBlock.iterator = startX;

    }

    DrawGridToTexture() {
        if (!this.textureProvider) return;

        // this.pixelData.fill(0);
        // for (let i = 0; i < this.pixelData.length; i += 4) {
        //     this.pixelData[i] = 0;    // R (Red)
        //     this.pixelData[i+1] = 0;    // G
        //     this.pixelData[i+2] = 0;    // B
        //     this.pixelData[i+3] = 0;  // Alpha (Semi-transparent)
        // }

        // 2. Draw the Sand on top
        for (let x = 0; x < this.width; x++) {
            for (let y = 0; y < this.height; y++) {
                const cell = this.grid.cells[x][y];
                
                if (!(cell.y === this.gameOverLine)){
                    if (!cell?.textureRedraw) continue;
                }
                cell.textureRedraw = false;

                if (cell.value === 1 || cell.y === this.gameOverLine) {
                    const index = (y * this.width + x) * 4;
                    // Default (yellow sand – warmer)
                    let r = 235, g = 210, b = 90;
                    if (cell.color == Color.Red) {
                        r = 200; g = 60; b = 50;
                    }
                    if (cell.color == Color.Blue) {
                        r = 60; g = 110; b = 200;
                    }
                    if (cell.color == Color.Green) {
                        r = 70; g = 180; b = 100;
                    }
                    if (cell.y === this.gameOverLine) {
                        const pulse = 20 * Math.sin(getTime() * 6);
                        r = Math.min(255, 110 + pulse);
                    }

                    this.pixelData[index + 3] = this.nearGameOver ? 255 : 120;


                    this.pixelData[index + 0] = r; 
                    this.pixelData[index + 1] = g; 
                    this.pixelData[index + 2] = b; 
                    this.pixelData[index + 3] = 255; // Solid sand
                }else if (cell.value == 0 || cell.y === this.gameOverLine)
                {
                    const index = (y * this.width + x) * 4;
                    this.pixelData[index + 0] = 0; 
                    this.pixelData[index + 1] = 0; 
                    this.pixelData[index + 2] = 0; 
                    this.pixelData[index + 3] = 0; // Solid sand
                }
            }
        }
        this.textureProvider.setPixels(0, 0, this.width, this.height, this.pixelData);
    }

    // CheckGameOver()
    // {
    //     const y = this.gameOverLine;

    //     for (let x = 0; x < this.width; x++) {
    //         if (this.grid.cells[x][y].value === 1 && ) {
    //             this.TriggerGameOver();
    //             return;
    //         }
    //     }
    // }

    TriggerGameOver() {
        print("Game Over!");
        this.gameOver = true;
        this.gameOverText.getSceneObject().enabled = true;
        this.gameOverText.enabled = true;
        this.gameOverText.text = "Game Over!\nScore: " + this.score;
        
        this.Leaderboard.submitScore(
            this.score,
            (userRecord) => {
                print("Score submitted! Rank: " + userRecord.globalExactRank);
            },
            (status) => {
                print("Leaderboard error: " + status);
            }
        );

        // this.TotalComboText.enabled = true;
        this.TotalComboText.text = "You hit " + this.totalCombos + " combos! and \n" + this.maxCombo + " combos Back To Back!";
        
        // this.LineClearedText.enabled = true;
        this.LineClearedText.text = "Lines Cleared: " + this.LineCleared;

        (global as any).AudioManager.playGameOver();
                    
    }




    //// Combo Animation ///// Chat gpt
    
    comboAnimTime: number = 0;
    comboAnimDuration: number = 3;

    comboStartScale: vec3 = new vec3(1, 1, 1);
    comboPeakScale: vec3 = new vec3(1.6, 1.6, 1);

    comboStartY: number = 0;
    comboRise: number = 0.05;

    comboAnimating: boolean = false;

    StartComboAnimation() {
        // Always reset animation
        this.comboText.enabled = true;
        let str1 = "COMBO x" + this.combo + "!\n";
        let str2 = "+" + (Math.pow(2, this.combo) * 1000);
        if (this.combo > 1) {
        this.comboText.text = str1 + str2;
        } else {
        this.comboText.text = str2;
        }
        this.comboAnimTime = 0;
        this.comboAnimating = true;

        // Cache start transform
        const tr = this.comboText.getSceneObject().getTransform();
        this.comboStartY = tr.getLocalPosition().y;
        tr.setLocalScale(this.comboStartScale);

        // Vibrant color based on combo
        if (this.combo < 3) this.comboText.textFill.color = new vec4(1, 1, 0, 1);
        else if (this.combo < 6) this.comboText.textFill.color = new vec4(1, 0.5, 0, 1);
        else this.comboText.textFill.color = new vec4(1, 0, 0, 1);

        // Update peak scale based on combo
        const punch = Math.min(this.combo * 0.2, 1.5);
        this.comboPeakScale = new vec3(1.4 + punch, 1.4 + punch, 1);
    }


    UpdateComboAnimation() {
        if (!this.comboAnimating) return;

        const dt = getDeltaTime();
        this.comboAnimTime += dt;

        const duration = this.comboAnimDuration; // total animation duration
        const t = Math.min(this.comboAnimTime / duration, 1);
        const easeOut = 1 - Math.pow(1 - t, 3);

        const tr = this.comboText.getSceneObject().getTransform();

        // Scale pop animation
        const scale = vec3.lerp(this.comboPeakScale, this.comboStartScale, easeOut);
        tr.setLocalScale(scale);

        // Float up
        const pos = tr.getLocalPosition();
        pos.y = this.comboStartY + easeOut * (0.1 + this.combo * 0.02);
        tr.setLocalPosition(pos);

        // Fade out slowly
        const alpha = 1 - easeOut * 0.7;
        let color: vec4;
        if (this.combo < 3) color = new vec4(1, 1, 0, alpha);
        else if (this.combo < 6) color = new vec4(1, 0.5, 0, alpha);
        else color = new vec4(1, 0, 0, alpha);

        this.comboText.textFill.color = color;

        // Animation complete
        if (t >= 1) {
            this.comboAnimating = false;
            // Optionally keep text visible a bit longer
            this.comboText.enabled = false; // you can fade it out manually later
        }

        // Small screen shake for big combos
        if (this.combo >= 4) {
            const cam = this.getSceneObject().getParent();
            cam.getTransform().setLocalPosition(new vec3(Math.sin(getTime() * 40) * 0.01, 0, 0));
        }
    }


    comboLineAnimTime: number = 0;
    comboLinePunch: number = 0;
    comboLineVisible: boolean = false;

    UpdateComboLineUI() {
        if (!this.comboLine) return;

        const tr = this.comboLine.getSceneObject()
            .getComponent("Component.ScreenTransform");

        // Hide when no combo
        if (this.comboTimer <= 0) {
            this.comboLineVisible = false;
            tr.scale = new vec3(0, 1, 1);
            this.comboLine.enabled = false;
            return;
        }

        this.comboLine.enabled = true;

        // ---- TIME PROGRESS ----
        const t = Math.max(this.comboTimer / this.comboTime, 0);

        // ---- PUNCH ANIMATION ----
        this.comboLineAnimTime += getDeltaTime();
        const punchDecay = Math.exp(-this.comboLineAnimTime * 8);
        const punch = this.comboLinePunch * punchDecay;

        // Final X scale
        const scaleX = Math.max(0, t + punch);

        tr.scale = new vec3(scaleX, 1, 1);

        // ---- COLOR BASED ON COMBO ----
        let color: vec4;
        if (this.combo < 3)
            color = new vec4(1.0, 0.82, 0.45, 1.0)
        else if (this.combo < 6)
            color = new vec4(1.0, 0.55, 0.35, 1.0)
        else
            color = new vec4(0.95, 0.35, 0.55, 1.0)

        // Pulse near expiry
        if (t < 0.3) {
            const blink = 0.6 + 0.4 * Math.sin(getTime() * 18);
            color.w = blink;
        }


        // ---- BEATING COLOR PULSE (SINE) ----

        // Base frequency and scaling
        const baseFreq = 2.0;                 // slow beat at low combo
        const comboFreqBoost = 0.6;           // frequency increase per combo
        const freq = baseFreq + this.combo * comboFreqBoost;

        // Sine beat (0..1)
        const beat = 0.5 + 0.5 * Math.sin(getTime() * freq * Math.PI * 2);

        // Strength of the pulse
        const pulseStrength = Math.min(0.35, this.combo * 0.05);

        // Apply pulse by brightening color
        color.x += beat * pulseStrength; // R
        color.y += beat * pulseStrength; // G
        color.z += beat * pulseStrength; // B

        if (this.combo >= 6) {
            const fastBeat = Math.sin(getTime() * freq * 2.5);
            color.x += fastBeat * 0.15; // extra red punch
        }

        this.comboLine.mainMaterial.mainPass.baseColor = color;
    }

}

export class Grid{
    cells: Sand[][] = [];

    constructor(width: number, height: number) {
        for (let x = 0; x < width; x++) {
            this.cells[x] = [];
            for (let y = 0; y < height; y++) {
                this.cells[x][y] = new Sand();
                this.cells[x][y].x = x;
                this.cells[x][y].y = y;
            }
        }
    }

    getCell(x: number, y: number): Sand | null {
        if (x < 0 || y < 0 || x >= this.cells.length || y >= this.cells[0].length) {
            return null;
        }
        return this.cells[x][y];
    }

    // resetVisitedFlag(){
    //     const width = this.cells.length;
    //     const height = this.cells[0].length;
    //     for (let x = 0; x < width; x++) {
    //         const col = this.cells[x];
    //         for (let y = 0; y < height; y++) {
    //             const cell = col[y];
    //             cell.visited = false;
    //             cell.leftConnected = false;
    //             cell.rightConnected = false;
    //             cell.breakable = false;
    //         }
    //     }
    // }

}

export class Block {
    cells: Sand[] = [];
    id: number = 0;
    shape: any;
    xthTop: Map<number, number> = new Map();
    rigid: boolean = true;
    iterator: number = 0;

    constructor(id: number, shape: any) {
        this.id = id;
        this.shape = shape;
    }
}


export class Sand {
    x: number = 0;
    y: number = 0;

    value: number = 0;
    moved: boolean = false;
    color: Color = Color.Red;
    
    stable: boolean = false;
    rigid: boolean = false;
    blockID: number = 0;
    
    
    leftConnected: boolean = false;
    rightConnected: boolean = false;
    breakable: boolean = false;
    isBreaking: boolean = false;
    // visited: boolean = false;
    visitedID: number = -1;

    textureRedraw: boolean = true;
    // isGameOverLine: boolean = false;
}

export enum Color{
    Red,
    Green,
    Yellow,
    Blue,
    GreyRed
}

const TETRIS_SHAPES = {
    "A": {
        matrix: [
            [1],
            [1],
            [1],
            [1]
        ]
    },
    "B": {
        matrix: [
            [1, 1, 1, 1]
        ]
    },
    "C": {
        matrix: [
            [1, 1],
            [1, 1]
        ]
    },
    "D": {
        matrix: [
            [1, 1, 1],
            [0, 1, 0]
        ]
    },
    "e": {
        matrix: [
            [0, 1, 0],
            [1, 1, 1]
        ]
    },
    "f": {
        matrix: [
            [1, 0],
            [1, 1],
            [1, 0]
        ]
    },
    "g": {
        matrix: [
            [0, 1],
            [1, 1],
            [0, 1]
        ]
    },
    "h": {
        matrix: [
            [0, 1, 1],
            [1, 1, 0]
        ]
    },
    "i": {
        matrix: [
            [1, 1, 0],
            [0, 1, 1]
        ]
    },
    "j": {
        matrix: [
            [1, 0],
            [1, 1],
            [0, 1]
        ]
    },
    "k": {
        matrix: [
            [0, 1],
            [1, 1],
            [1, 0]
        ]
    },
    "l": {
        matrix: [
            [1, 0],
            [1, 0],
            [1, 1]
        ]
    },
    "m": {
        matrix: [
            [0, 1],
            [0, 1],
            [1, 1]
        ]
    },
    "n": {
        matrix: [
            [1, 1],
            [1, 0],
            [1, 0]
        ]
    },
    "o": {
        matrix: [
            [1, 1],
            [0, 1],
            [0, 1]
        ]
    },
    "p": {
        matrix: [
            [1, 1, 1],
            [0, 0, 1],
        ]
    },
    "q": {
        matrix: [
            [1, 1, 1],
            [1, 0, 0],
        ]
    },
    "r": {
        matrix: [
            [0, 0, 1],
            [1, 1, 1],
        ]
    },
    "s": {
        matrix: [
            [1, 0, 0],
            [1, 1, 1],
        ]
    },
    "t": {
        matrix: [
            [1, 1, 1],
            [1, 0, 1],
        ]
    },
    "u": {
        matrix: [
            [1, 0, 1],
            [1, 1, 1],
        ]
    },
    "V": {
        matrix: [
            [1, 0, 1],
            [1, 0, 1],
            [0, 1, 0],
        ]
    }
    
};