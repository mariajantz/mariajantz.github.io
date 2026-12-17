//note: in testing run from terminal with: npx serve . since Firefox doesn't allow importing from local for security

//hello! if you're reading this, welcome to the backend of this color generator. I used this project in part to
//teach myself js, so there is a bit of a hodgepodge of code going on - but if it works...
//by Maria Jantz, 2023

//TODO NEXT
//check the uniformity situation/lightness situation - may need to mess with axes. 
//change ideal for diverging case (3 point not 2)
//add uniformity calculation for each of the different types of colorblindness

//add constrain saturation?
//Add input by a list???
//add "share palette" link that auto inputs the colors (maybe just add hexes at end of link? or rgb vals)
//cleaner buttons 
//add this link: http://poynton.ca/ColorFAQ.html, https://www.kennethmoreland.com/color-maps/ColorMapsExpanded.pdf (got the maps from there)


let undoArr = []; //initialize global array 
let lockArr = []; //initialize locked array (also update this when undo/redo)
const cpickArr = {}; //these have to be globally tracked because they're objects (class in code not findable by id in doc)
let undoIdx = -1;
let catVisited = false;
let clrOut = []; //current color (done separately bc of smoothing)
var curScheme = ''; //'cat' or 'grad': which layout the grid currently uses
var stretchLocksNext = false; //set when switching to gradient so the next regen stretches locks
var recolorState = {}; //example images in the plots section, per image: {img, spec_clrs}

initializePage()

const gridlist = document.getElementById("color-grid");
new Sortable(gridlist, { //this only works if that library is imported properly
    animation: 100,
    onEnd: function () {
        updateUndo();
    }
});

function initializePage() {
    //pull the values from the settings 
    //generate a set of rgb colors matching the settings
    //save those colors to undo array
    //populate those colors
    resetDefaults();

    document.getElementById('undo').onclick = undo;
    document.getElementById('undo').disabled = true; //caching means I have to force this
    document.getElementById('redo').onclick = redo;
    document.getElementById('redo').disabled = true;
    document.getElementById('reset').onclick = resetDefaults;
    document.getElementById('unlock').onclick = unlockAll;
    document.getElementById('apply-smooth').onclick = applySmoothed;
    document.getElementById('generate').onclick = regenColors;
    document.getElementById('regenerate').onclick = regenColors;
    document.getElementById('grad-scheme').onclick = gradDefaults;
    document.getElementById('cat-scheme').onclick = switchToCat;
    document.getElementById('add-color').onclick = addColor;
    document.getElementById('export-left').onchange = exportVals;
    document.getElementById('export-reset').onclick = exportVals;
    document.getElementById('export-copy').onclick = copyVals;
    document.getElementById('savebutton').onclick = saveVals;
    document.getElementById('min_bright').addEventListener('change', function () { validBright(this); });
    document.getElementById('max_bright').addEventListener('change', function () { validBright(this); });
    document.getElementById('sort').onmouseup = sort;
    document.getElementById('plots-left').onclick = restylePlot;
    populateCmapSelect();
    document.getElementById('mpl-cmap').onchange = loadMplCmap;
    document.getElementById('color-list-btn').onclick = loadColorList;

    //keep the L* plot aligned with the color columns when the window resizes,
    //and the categorical plots level with the distance matrix
    let perceptResize;
    window.addEventListener('resize', function () {
        clearTimeout(perceptResize);
        perceptResize = setTimeout(function () {
            if (document.getElementById('percept-plot').style.display != 'none') {
                populatePercept(undoArr[undoIdx]);
            }
            if (document.getElementById('dist-plot').style.display != 'none') {
                syncPlotHeights();
            }
        }, 150);
    });

    populatePlots();
    populatePercept(undoArr[undoIdx]);
    // Plotly.newPlot('percept-plot', makePerceptPlot(), layout, {
    //     responsive: true,
    //     displaylogo: false,
    //     staticPlot: true,
    //     showlegend: false
    // });

}

function copyVals() {
    var valsOut = document.getElementById('export-target').textContent;
    console.log(valsOut)
    navigator.clipboard.writeText(valsOut);
}

function saveVals() {

    //populate the colors to the saved zone
    var sdiv = document.getElementById('saved-target'); 

    if (sdiv.children.length>=10){
        return
    }

    //style table
    sdiv.style.display = 'flex';
    sdiv.style.flexDirection = 'column';
    sdiv.style.flexBasis = '1em';
    sdiv.style.gap = '3px';

    var sset = document.createElement('div');
    // sset.draggable = true;
    sset.className = "savedrow"; //TODO may need different unique identifier here to accomodate moving columns 
    sdiv.appendChild(sset);

    //style table
    sset.style.display = 'flex';
    sset.style.flexDirection = 'row';
    sset.style.flexBasis = '1em';
    sset.style.gap = '3px';
    sset.style.marginBottom = '.5em'; 


    let curLocks = getLocked();
    for (let clri = 0; clri < undoArr[undoIdx].length; clri++) {
        var sval = document.createElement('div');
        sval.style.width = '1.5em';
        sval.style.backgroundColor = "rgb(" + undoArr[undoIdx][clri][0] + "," + undoArr[undoIdx][clri][1] + "," + undoArr[undoIdx][clri][2] + ")";   
        //remember lock state so it can be restored on load; mark locked swatches with a dark underline
        sval.dataset.locked = curLocks[clri] ? '1' : '0';
        if (curLocks[clri]) {
            sval.style.boxShadow = 'inset 0 -4px 0 #1b1b1b';
            sval.title = 'locked';
        }
        sset.appendChild(sval)
    }

    //trash can
    var tbutton = document.createElement('button');
    tbutton.classList.add('trash')
    tbutton.classList.add('btn')
    tbutton.addEventListener('click', function () {
        this.parentNode.remove();
    });

    sset.appendChild(tbutton);

    //button to repopulate!
    var radios = document.getElementsByClassName('scheme-type');

    var repop = document.createElement('button');
    repop.classList.add('repop')
    repop.classList.add('btn')
    repop.classList.add('categorical-' + radios[0].checked)
    
    //also get the lightness, gradient smoothing, and diverging values (only gradient)
    if (!radios[0].checked){
        var light = document.getElementById('lightcorrect');
        var smooth = document.getElementById('smoothing');
        var diverge = document.getElementById('diverging');

        repop.classList.add('light-' + light.checked)
        repop.classList.add('div-' + diverge.checked)
        repop.classList.add('smooth-' + smooth.value)
        repop.classList.add('ends-' + document.getElementById('forceends').checked)
    }

    repop.addEventListener('click', function () {
        loadSaved(this.parentNode)
    });

    sset.appendChild(repop);
    
    //TODO add a limit to how many can be saved. (10?)
}

function loadSaved(clrrow){
    //similar to reset plot

    var clrArr = [];
    var lockedArr = [];
    let setRad = 0;
    let setLight = false; 
    let setDiverge = false; 
    let setSmooth = 30; 
    let setEnds = false; 
    for (let i = 0; i < clrrow.children.length; i++) {
        if (clrrow.children[i].tagName == 'DIV'){
            clrArr.push(colorValues(clrrow.children[i].style.backgroundColor));
            lockedArr.push(clrrow.children[i].dataset.locked == '1' ? 1 : 0) //restore saved locks
        }
        // console.log('classes', clrrow.children[i].classList)
        if (clrrow.children[i].classList.contains('repop')){
            
            if (clrrow.children[i].classList.contains('categorical-true')) {
                setRad = 0;
            }
            else {
                setRad = 1;
                setLight = clrrow.children[i].classList.contains('light-true')
                setDiverge = clrrow.children[i].classList.contains('div-true')
                setEnds = clrrow.children[i].classList.contains('ends-true')
                for (var val = 0; val < clrrow.children[i].classList.length; val++) {
                    if (clrrow.children[i].classList[val].startsWith('smooth')) {
                        console.log(clrrow.children[i].classList[val].split('-')[1])
                        setSmooth = +clrrow.children[i].classList[val].split('-')[1];
                    }
                }
            }
        }
    }

    //reset to defaults for that set type
    var radios = document.getElementsByClassName('scheme-type');

    document.getElementById('export-spec').checked = false;

    if (setRad==0) {
        radios[0].checked = true; 
        catDefaults();
    } else {
        radios[1].checked = true; 
        gradDefaults();
        //also get the lightness, gradient smoothing, and diverging values (only gradient)
        document.getElementById('lightcorrect').checked = setLight;
        document.getElementById('smoothing').value = setSmooth;
        document.getElementById('diverging').checked = setDiverge;
        document.getElementById('forceends').checked = setEnds;
        
    }

    updateGrid(clrArr, lockedArr)

    updateUndo(); //keep the saved set itself in the undo history

    //gradients only: then regenerate (same as the Regenerate Colors button) so the
    //gradient is rebuilt with the saved settings; locked colors stay, the rest are redrawn.
    //categorical sets load exactly as saved.
    if (setRad == 1) {
        regenColors();
    }

}


function populateCmapSelect() {
    //fill the matplotlib colormap dropdown from window.MPL_CMAPS (assets/js/mplcmaps.js)
    let sel = document.getElementById('mpl-cmap');
    if (!window.MPL_CMAPS) {
        document.getElementById('mpl-load').style.display = 'none';
        return;
    }
    //placeholder so every real map triggers a change event (including the first one)
    let ph = document.createElement('option');
    ph.value = '';
    ph.textContent = 'Choose a colormap…';
    ph.selected = true;
    ph.disabled = true;
    sel.appendChild(ph);
    window.MPL_CMAPS.forEach(function (grp, gi) {
        let og = document.createElement('optgroup');
        og.label = grp.group;
        grp.maps.forEach(function (m, mi) {
            let opt = document.createElement('option');
            opt.value = gi + '-' + mi;
            opt.textContent = m.name;
            og.appendChild(opt);
        });
        sel.appendChild(og);
    });
}

function loadMplCmap() {
    let sel = document.getElementById('mpl-cmap');
    if (!sel.value) {
        return;
    }
    let idx = sel.value.split('-').map(Number);
    let grp = window.MPL_CMAPS[idx[0]];
    let cmap = grp.maps[idx[1]];
    let stops = cmap.colors.slice();

    var radios = document.getElementsByClassName('scheme-type');
    document.getElementById('export-spec').checked = false;
    let clrArr = [];

    if (grp.type != 'categorical' && radios[0].checked) {
        //gradient-type map while in categorical mode: stay categorical and sample the map
        //evenly at the current number of colors
        let n = +document.getElementById('num_clrs').value;
        clrArr = chroma.scale(stops).mode('rgb').colors(n).map(hexToRgbArr);
    } else if (grp.type == 'categorical') {
        //qualitative maps: use their listed colors as a categorical set
        if (!radios[0].checked) {
            radios[0].checked = true;
            catDefaults();
        }
        clrArr = stops.slice(0, 20).map(hexToRgbArr); //tool max is 20 colors
    } else {
        if (!radios[1].checked) {
            radios[1].checked = true;
            gradDefaults();
        }
        let n = +document.getElementById('num_clrs').value;
        let diverging = grp.type == 'diverging';
        if (diverging && n % 2 == 0) {
            n = n < 20 ? n + 1 : n - 1; //diverging needs an odd count
        }
        document.getElementById('diverging').checked = diverging;
        //sample the map evenly (stops are 64 evenly spaced samples of the original map)
        clrArr = chroma.scale(stops).mode('rgb').colors(n).map(hexToRgbArr);
    }

    updateGrid(clrArr, Array(clrArr.length).fill(0));
    updateUndo();
}

function parseColorList(text) {
    //pull every color out of free text. Accepts hex (#abc, #aabbcc, aabbcc), rgb()/rgba(),
    //[r, g, b] or (r, g, b) in 0-255 or 0-1, and CSS color names. Returns {colors, skipped}.
    const re = /(rgba?\([^)]*\))|([\[(]\s*-?[\d.]+\s*,\s*-?[\d.]+\s*,\s*-?[\d.]+\s*(?:,\s*[\d.]+\s*)?[\])])|(#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|\b[0-9a-fA-F]{6}\b)|(\b[a-zA-Z]+\b)/g;
    let colors = [];
    let skipped = [];
    let m;
    while ((m = re.exec(text)) !== null) {
        let tok = m[0];
        try {
            if (m[1]) {
                //rgb(...) / rgba(...)
                let nums = tok.match(/-?[\d.]+%?/g) || [];
                if (nums.length < 3) throw 0;
                colors.push(nums.slice(0, 3).map(v => v.endsWith('%') ? parseFloat(v) * 2.55 : +v));
            } else if (m[2]) {
                //[r, g, b] or (r, g, b): treat as 0-1 if every value is <= 1
                let nums = tok.match(/-?[\d.]+/g).slice(0, 3).map(Number);
                let scale = nums.every(v => v <= 1) ? 255 : 1;
                colors.push(nums.map(v => v * scale));
            } else if (m[3]) {
                colors.push(chroma(tok.startsWith('#') ? tok : '#' + tok).rgb());
            } else if (m[4]) {
                //words: keep only real CSS color names (ignore e.g. "import", "cmap")
                if (chroma.valid(tok.toLowerCase())) {
                    colors.push(chroma(tok.toLowerCase()).rgb());
                }
                continue;
            }
        } catch (e) {
            skipped.push(tok);
        }
    }
    //clamp to 0-255 integers
    colors = colors.map(c => c.map(v => Math.max(0, Math.min(255, Math.round(v)))));
    return { colors: colors, skipped: skipped };
}

function loadColorList() {
    let msg = document.getElementById('color-list-msg');
    let parsed = parseColorList(document.getElementById('color-list').value);
    let clrs = parsed.colors;
    let note = '';

    if (clrs.length == 0) {
        msg.className = 'list-error';
        msg.textContent = 'No colors found. Try hex codes like #1f77b4.';
        return;
    }
    if (clrs.length < 2 && curScheme == 'grad') {
        msg.className = 'list-error';
        msg.textContent = 'Enter at least 2 colors for a gradient.';
        return;
    }
    //categorical: add to the colors already there (keeping their locks) instead of replacing them
    let appendCat = curScheme != 'grad';
    let existing = appendCat ? undoArr[undoIdx].map(c => c.slice()) : [];
    let existingLocks = appendCat ? getLocked() : [];
    if (appendCat) {
        let have = new Set(existing.map(c => c.join(',')));
        let fresh = clrs.filter(c => !have.has(c.join(',')));
        if (fresh.length < clrs.length) {
            note += ' (' + (clrs.length - fresh.length) + ' already in the set)';
        }
        clrs = fresh;
    }
    let room = 20 - existing.length;
    let limitNote = '';
    if (clrs.length > room) {
        limitNote = ' (only ' + Math.max(room, 0) + ' more fit; the tool holds 20)';
        clrs = clrs.slice(0, Math.max(room, 0));
    }
    if (parsed.skipped.length) {
        note += ' Skipped: ' + parsed.skipped.join(', ');
    }
    if (appendCat && clrs.length == 0) {
        msg.className = 'list-error';
        msg.textContent = 'No colors added' + note;
        return;
    }
    let added = clrs.length;
    if (appendCat) {
        existingLocks = existingLocks.concat(Array(clrs.length).fill(1));
        clrs = existing.concat(clrs);
    }

    document.getElementById('export-spec').checked = false;
    let n = +document.getElementById('num_clrs').value;

    if (curScheme == 'grad' && clrs.length < n) {
        //fewer colors than the gradient has: use them as evenly spaced, locked anchors
        //(in the order given) and fill in the gradient between them
        document.getElementById('diverging').checked = false;
        let tmp = stretchLocks(clrs, Array(clrs.length).fill(1), n);
        updateGrid(tmp[0], tmp[1]);
        setLockedTopRow(tmp[0]);
        updateUndo(); //keeps the raw anchors in the undo history
        regenColors();
        note = ' as anchors of a ' + n + '-color gradient' + note;
    } else {
        if (curScheme == 'grad') {
            document.getElementById('diverging').checked = false;
        }
        //new colors are locked, so regenerate/add color keep them
        updateGrid(clrs, appendCat ? existingLocks : Array(clrs.length).fill(1));
        setLockedTopRow(clrs);
        updateUndo();
        checkMinWidth();
        togglePlots(clrs);

        //the grid stops adding columns when the window is too narrow for more
        let shown = document.querySelectorAll('#color-grid .row-1').length;
        if (shown < clrs.length) {
            added = Math.max(0, shown - existing.length);
            limitNote = ' (only ' + shown + ' colors fit at this window width)';
        }
    }

    msg.className = '';
    msg.textContent = (appendCat ? 'Added ' : 'Loaded ') + added + (added == 1 ? ' color' : ' colors') + limitNote + note;
}

function populatePlots() {
    var layout = {
        showlegend: false,
        height: 250,
        width: 360, //leaves room for the distance matrix beside the two plots
        margin: {
            l: 20,
            r: 20,
            b: 20,
            t: 20,
            pad: 1
        },
        xaxis: {
            autorange: true,
            showgrid: true,
            zeroline: false,
            showline: false,
            autotick: true,
            ticks: '',
            showticklabels: false
        },
        yaxis: {
            autorange: true,
            showgrid: true,
            zeroline: false,
            showline: false,
            autotick: true,
            ticks: '',
            showticklabels: false
        }
    }

    Plotly.newPlot('line-plot', makeData(), layout, {
        responsive: true,
        displaylogo: false,
        staticPlot: true,
        showlegend: false
    });

    Plotly.newPlot('scatter-plot', makeDataScatter(), layout, {
        responsive: true,
        displaylogo: false,
        staticPlot: true,
        showlegend: false
    });

    drawDistMatrix();
}

function drawDistMatrix() {
    //categorical view: pairwise perceptual distance (CIEDE2000 deltaE) between the colors,
    //as a lower-triangle matrix labeled with the colors themselves. Follows the
    //colorblind-simulation radio buttons in the Plots section.
    let target = document.getElementById('dist-plot');
    let clrs = undoArr[undoIdx] || [];
    let n = clrs.length;
    if (n < 2) {
        target.innerHTML = '';
        return;
    }
    const closeDE = 20; //below this, two colors are hard to tell apart in a plot
    let cbtype = currentCBType();
    let sim = clrs.map(c => toCB(c, cbtype).map(Math.round));
    let css = c => 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
    let shade = chroma.scale(['#f2f2f2', '#3a3a3a']).domain([0, 60]).mode('lab'); //grayscale: darker = more different

    //lower triangle only (the matrix is symmetric): rows are colors 2..n, columns colors 1..n-1
    let cell = Math.max(14, Math.min(36, Math.floor(330 / n)));
    let showNums = cell >= 26;

    let minDE = Infinity, minPair = [0, 1];
    let html = '<div class="dist-grid" style="grid-template-columns: repeat(' + n + ', ' + cell + 'px); grid-auto-rows: ' + cell + 'px;">';
    html += '<div></div>';
    for (let j = 0; j < n - 1; j++) {
        html += '<div class="dist-swatch" style="background:' + css(sim[j]) + '" title="Color ' + (j + 1) + '"></div>';
    }
    for (let i = 1; i < n; i++) {
        html += '<div class="dist-swatch" style="background:' + css(sim[i]) + '" title="Color ' + (i + 1) + '"></div>';
        for (let j = 0; j < n - 1; j++) {
            if (j >= i) {
                html += '<div></div>';
                continue;
            }
            let de = chroma.deltaE(css(sim[i]), css(sim[j]));
            let close = Math.round(de) < closeDE; //flag by the number shown, so a cell reading exactly closeDE is never flagged
            if (de < minDE) {
                minDE = de;
                minPair = [j, i];
            }
            let bg = shade(de);
            let ink = bg.luminance() < 0.3 ? '#fff' : '#1b1b1b';
            let cls = 'dist-cell' + (close ? ' dist-close' : '');
            html += '<div class="' + cls + '" style="background:' + bg.hex() + ';color:' + ink + '" title="Colors ' + (j + 1) + ' & ' + (i + 1) +
                ': \u0394E ' + de.toFixed(1) + (close ? ' (hard to tell apart)' : '') + '">' + (showNums ? Math.round(de) : '') + '</div>';
        }
    }
    html += '</div>';

    let views = ['full color', 'deuteranopia', 'protanopia', 'tritanopia', 'grayscale'];
    let summary = '<div class="dist-summary">Closest pair (' + views[cbtype] + '): ' +
        '<span class="dist-chip" style="background:' + css(sim[minPair[0]]) + '"></span>' +
        '<span class="dist-chip" style="background:' + css(sim[minPair[1]]) + '"></span> ' +
        '<b>\u0394E ' + minDE.toFixed(1) + '</b>' + (Math.round(minDE) < closeDE ? ' (hard to tell apart)' : '') + '</div>';
    let legend = '<div class="dist-legend">' +
        '<span class="dist-legend-item">\u0394E 0<span class="dist-ramp" style="background:linear-gradient(to right,' +
        shade(0).hex() + ',' + shade(60).hex() + ')"></span>60+</span>' +
        '<span class="dist-legend-item"><span class="dist-close dist-key"></span>under ' + closeDE + ': hard to tell apart</span></div>';

    target.innerHTML = '<div class="dist-title">Perceptual distance between colors (\u0394E)' +
        '<span class="tooltip"></span><span class="tooltiptext">CIEDE2000 color difference between each pair of colors, in the color-vision view ' +
        'selected on the left. Around 2 is just noticeable; pairs under ' + closeDE + ' are easy to confuse in a plot.</span></div>' +
        summary + html + legend;

    syncPlotHeights();
}

function syncPlotHeights() {
    //make the line and scatter plots as tall as the distance matrix when they sit beside it
    //(back to the default height when the matrix has wrapped below them)
    let dist = document.getElementById('dist-plot');
    let plots = ['line-plot', 'scatter-plot'].map(id => document.getElementById(id));
    if (plots.some(p => !p.layout)) {
        return; //plots not drawn yet
    }
    let besidePlots = dist.offsetHeight > 0 &&
        Math.abs(dist.getBoundingClientRect().top - plots[0].getBoundingClientRect().top) < 5;
    let h = besidePlots ? Math.max(180, Math.round(dist.offsetHeight)) : 250;
    plots.forEach(p => {
        if (p.layout.height != h) {
            Plotly.relayout(p, { height: h });
        }
    });
}


function perceptMargins(nClrs) {
    //pixel margins that put x=0 under the center of the first color column and
    //x=nClrs-1 under the center of the last one
    let plotDiv = document.getElementById('percept-plot');
    let cells = document.querySelectorAll('#color-grid .row-1');
    if (cells.length < 2 || cells.length != nClrs || plotDiv.offsetWidth == 0) {
        return { l: 0, r: 0 };
    }
    let plotRect = plotDiv.getBoundingClientRect();
    let first = cells[0].getBoundingClientRect();
    let last = cells[cells.length - 1].getBoundingClientRect();
    return {
        l: Math.max(0, first.left + first.width / 2 - plotRect.left),
        r: Math.max(0, plotRect.right - (last.left + last.width / 2))
    };
}

function populatePercept(clrs) {
    let num_clrs = clrs.length;
    let marg = perceptMargins(num_clrs);

    var layout = {
        showlegend: true,
        height: 250,
        // width: 800,
        margin: {
            l: marg.l,
            r: marg.r,
            b: 20,
            t: 20,
            pad: 0
        },
        xaxis: {
            // autorange: true,
            showgrid: false,
            zeroline: true,
            showline: false,
            autotick: true,
            ticks: '',
            showticklabels: false,
            range: [0, num_clrs - 1]
        },
        yaxis: {
            // autorange: true,
            // showgrid: false,
            zeroline: false,
            showline: false,
            autotick: true,
            // ticks: '',
            showticklabels: false,
            range: [0, 100]
        },
        legend: {
            "orientation": "h"
        }
    }

    Plotly.newPlot('percept-plot', makePerceptPlot(clrs), layout, {
        responsive: true,
        displaylogo: false,
        staticPlot: true,
        showlegend: false
    });
}


//deal with example plot
function makeData() {
    //generate random points for the correct number of traces, based on number of input colors 
    const xvals = [1, 2, 3, 4, 5, 6, 7, 8];
    var all_traces = [];
    for (var n = 0; n < undoArr[undoIdx].length; n++) {
        let tmptrace = {
            // name: 'trace ' + (n + 1),
            x: xvals,
            y: Array.from({ length: xvals.length }, () => Math.floor(Math.random() * 10 + n * 2)),
            line: {
                color: rgbArrTorgb(undoArr[undoIdx][n]),
                width: 3
            }
        }
        all_traces.push(tmptrace);
    }

    return all_traces
}

function makePerceptPlot(clrs) {
    //get xvals for the colors I'm using. Y vals are lightness in cielab.
    //clrs input should be spectrum if using gradient and individual colors if using categorical
    //make a list in which each point is duplicated 
    // Array.from(Array(10).keys())
    const xvals = Array.from(Array(clrs.length).keys());

    var lvals = [rgb2lab(clrs[0])[0]];
    var evals = [0];
    var all_traces = [];

    for (var n = 1; n < clrs.length; n++) {
        //get lightness L
        lvals.push(rgb2lab(clrs[n])[0])
        //then get delta E from last one
        evals.push(chroma.deltaE(clrs[n - 1], clrs[n]))
    }
    evals[0] = evals[1];
    evals = evals.map(x => x + median(lvals) - median(evals));


    var eideal = [median(evals), median(evals)]; //fit a dotted line to perfectly flat
    var lideal = [lvals[0], lvals[lvals.length - 1]]; //fit a dotted line to perfectly same slope

    let ltrace = {
        name: 'L*',
        x: xvals,
        y: lvals,
        marker: {
            size: 1
        },
        line: {
            width: 6,
            color: '#bbb'

        }
    }
    all_traces.push(ltrace);

    let litrace = {
        name: 'L* ideal',
        x: [xvals[0], xvals[xvals.length - 1]],
        y: lideal,
        marker: {
            size: 1
        },
        line: {
            dash: 3,
            width: 3,
            color: '#1b1b1b'
        }
    }

    all_traces.push(litrace);

    let etrace = {
        name: 'deltaE',
        x: xvals,
        y: evals,
        marker: {
            size: 1
        },
        line: {
            width: 6,
            color: '#abc7f8'

        }
    }

    all_traces.push(etrace);

    let eitrace = {
        name: 'deltaE ideal',
        x: [xvals[0], xvals[xvals.length - 1]],
        y: eideal,
        marker: {
            size: 1
        },
        line: {
            dash: 3,
            width: 3,
            color: '#435980'
        }
    }

    all_traces.push(eitrace);


    return all_traces;

}

function makeDataScatter() {
    //generate random points for the correct number of scatter categories, based on number of input colors 
    const xvals = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
    var all_traces = [];
    for (var n = 0; n < undoArr[undoIdx].length; n++) {
        let noffset = Math.random();
        let tmptrace = {
            // name: 'trace ' + (n + 1),
            x: xvals.map((xv) => xv * n + randNormal() / 1.5 - .5),
            y: Array.from({ length: xvals.length }, () => noffset + randNormal() * 2),
            mode: 'markers',
            type: 'scatter',
            marker: {
                color: rgbArrTorgb(undoArr[undoIdx][n]),
                opacity: .4,
                size: 12
                // width: 3
            }
        }
        all_traces.push(tmptrace);
    }
    return all_traces;
}

function randNormal() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random(); //Converting [0,1) to (0,1)
    while (v === 0) v = Math.random();
    let num = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    num = num / 10.0 + 0.5; // Translate to 0 -> 1
    if (num > 1 || num < 0) return randn_bm(); // resample between 0 and 1
    return num;
}


function makeSpectrum(clrs) {
    //interpolate the points on the spectrum
    let num_spec = 200;
    var spec_clrs = chroma.scale(clrs).colors(num_spec)// 

    // console.log(spec_clrs)

    var e = document.getElementById("spectrum-target");
    e.style.height = '3em';
    e.style.marginTop = '1em';
    e.style.display = 'flex';
    var crows = document.getElementsByClassName('row-0');

    // var crowwidth = crows[0].offsetWidth * crows.length;
    //TODO figure out actual width to use for these (might need to change number from 200??)
    //make a div for each color space with the same width as the rows above
    // var rows = 6; //TODO do this in not just RGB...maybe swap plots???

    //i like the idea of doing this with stairsteps but it might not be as pretty.
    for (var i = 0; i < num_spec; i++) {
        if (e.childElementCount < num_spec) {
            var newDiv = document.createElement('div');
            newDiv.id = 'spec-' + i;
        } else {
            var newDiv = document.getElementById('spec-' + i);
        }

        // console.log(crowwidth/num_spec); 

        newDiv.style.backgroundColor = spec_clrs[i]; //rgbArrTorgb(randColor()); 
        newDiv.style.flexBasis = '.8em';
        e.appendChild(newDiv);

    }

    //output full rgb colors (so I can send it to calculate lightness)
    return spec_clrs;

}

//example images are grayscale; recolor them with the current spectrum.
//sizing is handled in CSS (#img-flex canvas) so nothing moves on scroll/resize.

function currentCBType() {
    const ids = ['full', 'deut', 'prot', 'trit', 'gray'];
    for (let i = 0; i < ids.length; i++) {
        if (document.getElementById(ids[i]).checked) {
            return i;
        }
    }
    return 0;
}

function drawRecolored(imgname, cbtype) {
    const st = recolorState[imgname];
    if (!st || !st.img.complete || st.img.naturalWidth == 0) {
        return;
    }
    const canvas = document.getElementById(imgname);
    const ctx = canvas.getContext("2d");
    const img = st.img;
    const spec_clrs = st.spec_clrs;
    const ratio = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const clrRatio = (spec_clrs.length - 1) / 255;

    ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, 0, 0, img.naturalWidth * ratio, img.naturalHeight * ratio);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    //cache the converted colors so each spectrum entry is only converted once
    const lut = spec_clrs.map(c => toCB(hexToRgbArr(c), cbtype));
    for (let i = 0; i < data.length; i += 4) {
        //converting from grayscale img so mapping is easy
        let rgb = lut[Math.floor(data[i] * clrRatio)];
        data[i] = rgb[0]; //red
        data[i + 1] = rgb[1]; //green
        data[i + 2] = rgb[2]; //blue
    }
    ctx.putImageData(imageData, 0, 0);
}

function recolorImg(imgname, spec_clrs) {
    let st = recolorState[imgname];
    if (!st) {
        //first call for this image: load it once and hook up the colorblind radios once
        const img = new Image();
        img.crossOrigin = "anonymous";
        st = recolorState[imgname] = { img: img, spec_clrs: spec_clrs };
        img.onload = () => drawRecolored(imgname, currentCBType());
        img.src = "./assets/img/" + imgname + '.png';

        document.querySelectorAll("[name=radio-cbtype]").forEach(input => {
            input.addEventListener("change", () => drawRecolored(imgname, currentCBType()));
        });
        return;
    }
    st.spec_clrs = spec_clrs;
    drawRecolored(imgname, currentCBType());
}


function restylePlot() {
    var ele = document.getElementsByClassName('plotcolors');
    // var row0 = document.getElementsByClassName('row-0');
    var graphDiv = document.getElementById('line-plot');
    var scatterDiv = document.getElementById('scatter-plot');
    if (graphDiv.data.length < undoArr[undoIdx].length) {
        populatePlots();
    }
    for (var i = 0; i < ele.length; i++) {
        if (ele[i].checked) {
            //get the new color for each trace and set it
            for (var j = 0; j < graphDiv.data.length; j++) {
                // Choose correct separator
                // let rgb = row0[j + 1].style.backgroundColor;
                // let sep = rgb.indexOf(",") > -1 ? "," : " ";
                // // Turn "rgb(r,g,b)" into [r,g,b]
                // rgb = rgb.substring(4).split(")")[0].split(sep);
                // console.log(undoArr[undoIdx][j], i, toCB(undoArr[undoIdx][j], i))

                if (j >= undoArr[undoIdx].length) {
                    let update = {
                        'visible': false
                    };
                    Plotly.restyle(graphDiv, update, j);

                    let supdate = {
                        'visible': false
                    };
                    Plotly.restyle(scatterDiv, supdate, j);
                } else {
                    let update = {
                        'line.color': rgbArrTorgb(toCB(undoArr[undoIdx][j], i)),
                        'visible': true
                    };
                    Plotly.restyle(graphDiv, update, j);

                    let supdate = {
                        'marker.color': rgbArrTorgb(toCB(undoArr[undoIdx][j], i)),
                        'visible': true
                    };
                    Plotly.restyle(scatterDiv, supdate, j);
                }
            }
        }
    }
    drawDistMatrix();
}

function resetDefaults() {
    var radios = document.getElementsByClassName('scheme-type');
    //unlock all colors
    unlockAll();

    document.getElementById('export-spec').checked = false; 

    if (radios[0].checked) {
        catDefaults();
    } else {
        gradDefaults();
    }

    var ele = document.getElementsByClassName('plotcolors');
    // reset plotting to rgb
    if (!ele[0].checked) {
        ele[0].checked = true;
        if (catVisited) {
            restylePlot();
        }
    }

}

function applySmoothed() {
    //gradient only: make the Smoothed row (clrOut) the selected colors in the top row
    if (curScheme != 'grad' || clrOut.length != undoArr[undoIdx].length) {
        return;
    }
    //the two rows only differ in locked columns, where the top row keeps the chosen color
    setLockedTopRow(clrOut.map(c => c.slice()));
    updateUndo();
}

function setLockedTopRow(clrs) {
    //write the top (Full color) cell and picker of each LOCKED column. updateGrid/resetCol
    //deliberately skip these, so undo/redo and "Use smoothed colors" use this to set them exactly.
    let cols = document.getElementById('color-grid').children;
    let locks = getLocked();
    for (let i = 0; i < cols.length && i < clrs.length; i++) {
        if (!locks[i]) {
            continue;
        }
        let rgb = "rgb(" + clrs[i][0] + "," + clrs[i][1] + "," + clrs[i][2] + ")";
        document.getElementsByClassName('grid-cell row-1 ' + cols[i].id)[0].style.backgroundColor = rgb;
        let picker = cpickArr['cpick-' + cols[i].id];
        if (picker) {
            picker.setColor(rgb);
        }
    }
}

function switchToCat() {
    //clicking the Categorical radio: coming from a gradient, keep the current colors (and locks)
    //instead of generating a new set. Otherwise behave like before.
    if (curScheme != 'grad') {
        catDefaults();
        return;
    }
    let clrs = undoArr[undoIdx].map(c => c.slice());
    let locks = getLocked();

    catSettings();
    updateGrid(clrs, locks); //rebuilds the grid in categorical layout
    updateUndo();
    checkMinWidth();
    togglePlots(clrs);

    catVisited = true;
}

function catDefaults() {
    catSettings();
    document.getElementById('num_clrs').value = 6;

    regenColors();

    catVisited = true;

    //ADD HERE: remove the spectrum?
    //remove pictures and add plots
}

function catSettings() {
    //settings/UI for categorical mode (no color generation)
    curScheme = 'cat';
    document.getElementById('min_bright').value = 30;
    document.getElementById('max_bright').value = 80;

    document.getElementById('light-correct-check').style.display = 'none';
    document.getElementById('smooth_grad').style.display = 'none';
    document.getElementById('diverging-check').style.display = 'none';
    document.getElementById('force-ends-check').style.display = 'none';
    document.getElementById('force-ends-br').style.display = 'none';
    document.getElementById('smoothlabel').style.visibility = 'hidden';
    document.getElementById('apply-smooth-wrap').style.display = 'none';

    document.getElementById('color-grid').style.justifyContent = 'flex-start'; 
}

function gradDefaults() {
    curScheme = 'grad';
    stretchLocksNext = true; //first/last locked colors become the gradient's ends
    document.getElementById('num_clrs').value = 9;
    document.getElementById('min_bright').value = 10;
    document.getElementById('max_bright').value = 90;

    document.getElementById('light-correct-check').style.display = 'inline';
    document.getElementById('smooth_grad').style.display = 'inline';
    document.getElementById('smoothlabel').style.visibility = 'visible';
    document.getElementById('apply-smooth-wrap').style.display = 'inline';
    document.getElementById('diverging-check').style.display = 'inline';
    document.getElementById('force-ends-check').style.display = 'inline';
    document.getElementById('force-ends-br').style.display = 'inline';

    document.getElementById('color-grid').style.justifyContent = 'space-between'; 
    // justify - content: space - between in the color - grid div
    //regenerate the array

    regenColors();

    //ADD HERE: add the spectrum

}

function updateUndo() {
    let mem_cutoff = 50; //to do: this breaks
    //get array of colors
    let clrdivs = document.getElementById('color-grid').children;
    let outarr = [];
    
    let strow = getInitRow(); 
    let tmpClrOut = [];

    for (var i = 0; i < clrdivs.length; i++) {
        let clr = colorValues(clrdivs[i].children[1].style.backgroundColor);
        outarr.push([Math.round(clr[0]), Math.round(clr[1]), Math.round(clr[2])]);
        //get clrOut (ie deal with smoothing)
        let clr2 = colorValues(clrdivs[i].children[strow].style.backgroundColor);
        tmpClrOut.push([Math.round(clr2[0]), Math.round(clr2[1]), Math.round(clr2[2])]);
    }
    clrOut = tmpClrOut; 

    if (undoArr.length != undoIdx + 1) {
        //deals with undo then do something else 
        undoArr.splice(undoIdx + 1, undoArr.length - undoIdx)
        lockArr.splice(undoIdx + 1, lockArr.length - undoIdx)
        document.getElementById('redo').disabled = true;
    }

    undoArr.push(outarr);

    //also new lock states
    lockArr.push(getLocked());

    //if length of undo array is too long, delete the first one
    if (undoArr.length >= mem_cutoff) {
        undoArr.shift();
        lockArr.shift();
    } else {
        undoIdx++;
    }
    if (undoIdx > 0) {
        document.getElementById('undo').disabled = false;
    }

    // document.getElementById('undosteps').innerHTML = undoIdx; 

    //any time this gets updated, also update the exported values
    exportVals();

    var radios = document.getElementsByClassName('scheme-type');
    if (radios[0].checked && catVisited) {
        restylePlot();
    } else if (radios[0].checked){
        populatePlots();
    } else {
        // console.log('edit imgs')
        // console.log('percept')
        let spec_clrs = makeSpectrum(clrOut); //this must happen after the grid is updated.
        recolorImg('lowfreq', spec_clrs)
        recolorImg('highfreq', spec_clrs)
        recolorImg('ramonycajal', spec_clrs)
        populatePercept(clrOut);
    }

}

function regenColors() {
    var radios = document.getElementsByClassName('scheme-type');
    var tmp = []; //clr arr and lock vals
    
    if (radios[0].checked) {
        tmp = regenColorsCat();
    }
    else {
        tmp = regenColorsGrad();
        // makeSpectrum(tmp[0]) //TODO - call this differently - recalc for 200 clrs.
    }

    updateGrid(tmp[0], tmp[1]);
    // clrOut = tmp[0]; 

    //update the undoArr, index, locked
    updateUndo();

    checkMinWidth(); 

    // let spec_clrs = makeSpectrum(tmp[0]); //this must happen after the grid is updated.
    //calculate lightness and show
    togglePlots(tmp[0]); 

}

function togglePlots(clrArr) {
    var radios = document.getElementsByClassName('scheme-type');

    if (radios[0].checked) {
        //remove the images and replace with the plots
        document.getElementById('line-plot').style.display = 'inline';
        document.getElementById('scatter-plot').style.display = 'inline';
        document.getElementById('dist-plot').style.display = 'block';
        document.getElementById('lowfreq').style.display = 'none';
        document.getElementById('highfreq').style.display = 'none';
        document.getElementById('ramonycajal').style.display = 'none';
        document.getElementById('spectrum-target').style.display = 'none';
        document.getElementById('percept-plot').style.display = 'none';

        document.getElementById('spec-lbl').style.display = 'none';
        document.getElementById('percept-lbl').style.display = 'none';
        document.getElementById('spexport').style.display = 'none';

        if (catVisited) {
            restylePlot();
        }
    }

    else {
        // makeSpectrum(tmp[0]) 
        document.getElementById('spectrum-target').style.display = 'flex';
        let spec_clrs = makeSpectrum(clrArr); //this must happen after the grid is updated.

        document.getElementById('line-plot').style.display = 'none';
        document.getElementById('scatter-plot').style.display = 'none';
        document.getElementById('dist-plot').style.display = 'none';
        document.getElementById('lowfreq').style.display = 'inline';
        document.getElementById('highfreq').style.display = 'inline';
        document.getElementById('ramonycajal').style.display = 'inline';
        document.getElementById('percept-plot').style.display = 'flex';
        document.getElementById('spec-lbl').style.display = 'inline';
        document.getElementById('percept-lbl').style.display = 'inline';
        document.getElementById('spexport').style.display = 'inline';

        recolorImg('lowfreq', spec_clrs)
        recolorImg('highfreq', spec_clrs)
        recolorImg('ramonycajal', spec_clrs)

        populatePercept(clrOut);
    }
}

function stretchLocks(curClrs, lockedVals, n) {
    //map the current colors/locks onto n columns so the first locked color lands in the
    //first column and the last locked color in the last column; locks in between keep
    //their relative spacing. Used when switching to gradient or when the column count changed.
    let lockIdx = indexByBool([...Array(lockedVals.length).keys()], lockedVals);
    let outClrs = Array.from({ length: n }, (_, i) => curClrs[Math.min(curClrs.length - 1, Math.round(i * (curClrs.length - 1) / Math.max(1, n - 1)))]);
    let outLocks = Array(n).fill(0);
    if (lockIdx.length == 0) {
        return [outClrs, outLocks];
    }
    let first = lockIdx[0];
    let span = lockIdx[lockIdx.length - 1] - first;
    let prev = -1;
    for (let k = 0; k < lockIdx.length; k++) {
        let pos = (lockIdx.length == 1) ? 0 : Math.round((lockIdx[k] - first) / span * (n - 1));
        //keep positions distinct and leave room for the locks still to place
        pos = Math.max(pos, prev + 1);
        pos = Math.min(pos, n - (lockIdx.length - k));
        outClrs[pos] = curClrs[lockIdx[k]];
        outLocks[pos] = 1;
        prev = pos;
    }
    return [outClrs, outLocks];
}

function regenColorsGrad() {
    // console.log('gradient generate colors')

    let num_clrs = +document.getElementById('num_clrs').value; 
    let curClrs = undoArr[undoIdx];
    let newLocks = getLocked();
    if (stretchLocksNext || newLocks.length != num_clrs) {
        [curClrs, newLocks] = stretchLocks(curClrs, newLocks, num_clrs);
    }
    stretchLocksNext = false;
    const locksum = newLocks.reduce((partialSum, a) => partialSum + a, 0);
    let clrArr = [];
    var outLocks = Array(num_clrs).fill(0);
    var divergeBool = document.getElementById('diverging').checked;

    if (divergeBool) {
        let tmp = interpValsDiverging(curClrs, newLocks);
        clrArr = tmp[0];
        outLocks = tmp[1];
    }
    else if (locksum <= 2) {
        clrArr = interpVals(curClrs, newLocks);

        // newLocks.fill(0); //set all to zeros
        //now update the relevant locking! 
        if (locksum >= 1) {
            outLocks[0] = 1; //first one is going to be on the left
        }
        if (locksum == 2) {
            outLocks[outLocks.length - 1] = 1; //second on the right
        }

    } else {
        //MULTI-HUE WITH STEP CORRECTION
        //this is in line with: https://www.vis4.net/blog/2013/09/mastering-multi-hued-color-scales/
        let tmp = interpMulti(curClrs, newLocks); //UPDATE THIS -- deal with >20 case. 
        //also update this to deal with diverging colormaps....
        clrArr = tmp[0];
        //technically could use the locks from this function (nearest similar)
        //but with updated methods that's annoying
        outLocks = tmp[1];
        // newLocks.fill(0); //set all to zeros
        // for (var i = 0; i < tmp[1].length; i++) {
        //     outLocks[tmp[1][i]] = 1;
        // }
    }

    if (document.getElementById('forceends').checked) {
        clrArr = forceEndLightness(clrArr, divergeBool);
    }

    return [clrArr, outLocks];

}

function regenColorsCat() {
    //reset the whole array minus any locked
    //identify the locked values, pass those as locked and regenerate the rest
    let num_clrs = +document.getElementById('num_clrs').value;

    let genArr = genCandidates(indexByBool(undoArr[undoIdx], getLocked()).map(rgb2lab), num_clrs);

    let newLocks = getLocked();
    
    //This makes funky stuff happening with the lock but...
    //reindex based on the original array of undoIdx
    let clrArr = [];
    const locksum = newLocks.reduce((partialSum, a) => partialSum + a, 0);
    var lockct = 0;
    var unlockct = 0;

    //now update the locks! this is necessary in case going from larger to smaller num of colors
    var outLocks = Array(num_clrs).fill(0);
    if (locksum > num_clrs) {
        //if there are more locked than the new number of colors keep all
        outLocks = Array(locksum).fill(1);
    }

    if (outLocks.length < newLocks.length) {
        //get the indices of currently locked colors
        let idxLock = getBoolIdx(newLocks).reverse();
        let maxVal = num_clrs;
        // let scootVal = maxVal; 
        for (var i = 0; i <= idxLock.length; i++) {
            //choose the colors that are larger than the num clrs
            //any of the colors that are larger should get decremented
            // console.log(idxLock)
            if (idxLock[i] >= maxVal) {
                maxVal--;
                idxLock[i] = maxVal;
            }
        }

        for (var i = 0; i < idxLock.length; i++) {
            outLocks[idxLock[i]] = 1;
        }
        newLocks = outLocks;

    } else {
        outLocks = newLocks; 
    }


    for (var i = 0; i < genArr.length; i++) {
        //add to the array depending if locked or not
        if (newLocks[i] == 1) {
            //add from locked (beginning of array)
            clrArr.push(genArr[lockct]);
            lockct++;
        } else {
            //add from unlocked (mid of array)
            clrArr.push(genArr[locksum + unlockct]);
            unlockct++;
        }
    }


    return [clrArr, outLocks];

    //update the undoArr, index, locked
    // updateUndo(); 

    //do the plotting update
}

function indexByBool(arr, boolIdx) {
    var res = [];
    for (var i = 0; i < boolIdx.length; i++) {
        if (boolIdx[i] == 1) {
            res.push(arr[i]);
        }
    }
    return res;
}

function getBoolIdx(boolIdx) {
    var res = [];
    for (var i = 0; i < boolIdx.length; i++) {
        if (boolIdx[i] == 1) {
            res.push(i);
        }
    }
    return res;
}

function sort() {
    //wrapper function for each kind of sort
    let sortcat = document.getElementById('sort').selectedOptions[0].value;
    let sortorder = [];

    if (sortcat == 'none') {
        sortorder = sortDist();
        // console.log(sortorder); 

    } else if (sortcat == 'value') {
        sortorder = sortValue();

    } else if (sortcat == 'hue') {
        sortorder = sortHue();

    } else if (sortcat == 'random') {
        sortorder = [...Array(undoArr[undoIdx].length).keys()];
        shuffle(sortorder);
    } else if (sortcat == 'reverse') {
        sortorder = [...Array(undoArr[undoIdx].length).keys()];
        sortorder.reverse();
    }
    var reordered = sortorder.map(
        index => undoArr[undoIdx][index]);
    var reorderedLocks = sortorder.map(
        index => lockArr[undoIdx][index]);

    updateGrid(reordered, reorderedLocks);

    updateUndo();

    if (document.getElementById('spectrum-target').style.display != 'none') {
        makeSpectrum(undoArr[undoIdx])
    }

}

function shuffle(array) {
    let currentIndex = array.length;

    // While there remain elements to shuffle...
    while (currentIndex != 0) {

        // Pick a remaining element...
        let randomIndex = Math.floor(Math.random() * currentIndex);
        currentIndex--;

        // And swap it with the current element.
        [array[currentIndex], array[randomIndex]] = [
            array[randomIndex], array[currentIndex]];
    }
}

function sortValue() {
    //tmp function - will need to make a different sorting option for each of these!
    //color distance, hue, value
    //go through and rearrange the order in undoArr, undoIdx, do basically like regenColors method
    let vals = [];
    for (var i = 0; i < undoArr[undoIdx].length; i++) {
        let tmp = rgb2lab(undoArr[undoIdx][i]);
        vals.push(tmp[0]); //array of lightnesses
    }

    return sortIdx(vals).sortIndices;
}

function sortHue() {
    //tmp function - will need to make a different sorting option for each of these!
    //color distance, hue, value
    //go through and rearrange the order in undoArr, undoIdx, do basically like regenColors method
    let vals = [];
    for (var i = 0; i < undoArr[undoIdx].length; i++) {
        let tmp = rgbToHsl(rgbArrTorgb(undoArr[undoIdx][i]));
        vals.push(tmp[0]); //array of lightnesses
    }

    return sortIdx(vals).sortIndices;
}

function sortDist() {
    let clrLab = undoArr[undoIdx].map(rgb2lab);
    let dists = calcDist(clrLab, clrLab);

    //by median of the mins, choose the first value.
    var med_dists = [];
    for (var i = 0; i < dists.length; i++) {
        med_dists.push(median(dists[i]));
    }

    var sorted_dists = sortIdx(med_dists);
    var outIdx = [sorted_dists.sortIndices.reverse()[0]];
    var outLab = [clrLab[outIdx]];

    //for the remaining indices...
    //calculate distance from the values added to the array
    for (var i = 1; i < clrLab.length; i++) {
        dists = calcDist(clrLab, outLab);
        //calculate highest minimum value! (farthest from other colors)
        let minlst = [];
        for (var j = 0; j < dists.length; j++) {
            minlst.push(Math.min(...dists[j]));
        }
        //get the highest min
        let maxval = Math.max(...minlst);
        outIdx.push(minlst.indexOf(maxval));
        outLab.push(clrLab[minlst.indexOf(maxval)]);
    }


    return outIdx;

}

function updateGrid(clrArr, lockedArr) {
    let e = document.getElementById('color-grid');
    let ech = e.children;
    // let curLocked = getLocked(); //actually this may not work bc this is also used for undo; maybe pass in

    if (ech.length>1) {
        if (ech[0].childElementCount != getInitRow()+6){
            //clear and update grid if switching btw categorical/gradient
            for (var i = ech.length; i-- > 0;) {
                delete cpickArr['cpick-' + ech[i].id];
                ech[i].remove();
            }   
        }
    }


    for (var i = 0; i < clrArr.length; i++) {
        //cycle through colors and update them; deal with deleted vals
        // let colid = 'col-' + i.toString();
        let colid = -1;
        let elem = -1;
        if (i < ech.length) {
            //if i is less than the number of colors already populated
            colid = ech[i].id;
            elem = ech[i];
        } else {
            //get next unused column number
            colid = 'col-' + getColId().toString();
            elem = document.getElementById(colid);
        }
        // fill in or add a color if necessary
        // console.log(i, clrArr[i], colid)
        if (elem) {
            //set the color as locked/unlocked
            let lockdiv = document.getElementsByClassName(elem.id)[1].children;
            let lockbutt = [];
            for (var j = 0; j < lockdiv.length; j++) {
                if (lockdiv[j].classList.contains('lock')) {
                    lockbutt = lockdiv[j];
                    break;
                }
            }

            if (lockedArr[i] == 0 && lockbutt.classList.contains('locked')) {
                lockToggle(lockbutt)
                //if column with that id exists and is locked reset AFTER updating lock
                resetCol(clrArr[i], colid);
            } else if (lockedArr[i] == 1 && !lockbutt.classList.contains('locked')) {
                //if column not locked but locking, reset BEFORE updating lock
                resetCol(clrArr[i], colid);
                lockToggle(lockbutt)
            } else {
                resetCol(clrArr[i], colid);
            }
            
        }
        else {
            
            //add a color
            populateColor(...clrArr[i])
            //pass out elem in case locking is needed!
            elem = e.children[i]; //define this so I can pass to locking
            if (!elem) {
                //column wasn't added (grid too narrow for more colors - see checkMinWidth)
                break;
            }
            document.getElementById('num_clrs').value++;
            // console.log('hi', elem)
            // console.log(lockedArr[i], elem.children[0].children[0].classList.contains('locked'))

            //set the color as locked/unlocked
            let lockdiv = document.getElementsByClassName(elem.id)[1].children;
            let lockbutt = [];
            for (var j = 0; j < lockdiv.length; j++) {
                if (lockdiv[j].classList.contains('lock')) {
                    lockbutt = lockdiv[j];
                    break;
                }
            }

            if (lockedArr[i] == 0 && lockbutt.classList.contains('locked')) {
                lockToggle(lockbutt)
            } else if (lockedArr[i] == 1 && !lockbutt.classList.contains('locked')) {
                lockToggle(lockbutt)
            }
        }



    }

    //remove added colors
    if (clrArr.length < ech.length) {
        // console.log('delete extra columns')
        for (var i = ech.length; i-- > clrArr.length;) {
            delete cpickArr['cpick-' + ech[i].id];
            ech[i].remove();
        }
    }

    document.getElementById('num_clrs').value = clrArr.length;
}

function undo() {
    //step back in undo Array
    undoIdx--;

    updateGrid(undoArr[undoIdx], lockArr[undoIdx]);
    setLockedTopRow(undoArr[undoIdx]);
    checkMinWidth();

    document.getElementById('redo').disabled = false;
    if (undoIdx == 0) {
        document.getElementById('undo').disabled = true;
    }
    // document.getElementById('undosteps').innerHTML = undoIdx;
    console.log('Need to track whether each is gradient or categorical for plot type backtracking')
    
    togglePlots(undoArr[undoIdx])
}

function redo() {
    undoIdx++;
    //step forward in undo Array
    updateGrid(undoArr[undoIdx], lockArr[undoIdx]);
    setLockedTopRow(undoArr[undoIdx]);
    checkMinWidth();

    document.getElementById('undo').disabled = false;
    //if at the end of the array, disable
    if (undoIdx == undoArr.length - 1) {
        document.getElementById('redo').disabled = true;
    }
    // document.getElementById('undosteps').innerHTML = undoIdx;

    togglePlots(undoArr[undoIdx])
}


function exportVals() {
    var radios = document.getElementsByClassName('export-select');

    var rchoose = 0;
    let pyflag = false; 
    for (var r = 0; r < radios.length; r++) {
        if (radios[r].checked) {
            rchoose = radios[r].id
            break;
        }
    }
    if (rchoose=='python'){
        rchoose = 'rgb1'; 
        pyflag = true; 
    }

    // console.log(document.getElementById('format-text').value)
    var strFormat = document.getElementById('format-text').value.toString();
    var regex = /X/g, result, indices = [];
    while ((result = regex.exec(strFormat))) {
        indices.push(result.index);
    }
    if ((rchoose == 'rgb255' || rchoose == 'rgb1' || rchoose == 'hue') && indices.length != 3) {
        strFormat = '[X, X, X]';
        indices = [];
        while ((result = regex.exec(strFormat))) {
            indices.push(result.index);
        }
    } else if ((rchoose == 'hex') && indices.length != 1) {
        strFormat = 'X';
        indices = [];
        while ((result = regex.exec(strFormat))) {
            indices.push(result.index);
        }
    } else if ((rchoose == 'cmyk') && indices.length != 4) {
        strFormat = '(X, X, X, X)';
        indices = [];
        while ((result = regex.exec(strFormat))) {
            indices.push(result.index);
        }
    }
    // console.log(indices)
    // //depending which radio button is selected, cycle through the colors and get their values in that format
    // var row0 = document.getElementsByClassName('row-0'); 
    let clrArr = []; 

    if (document.getElementById('export-spec').checked) {
        let num_spec = 200;
        clrArr = chroma.scale(clrOut).colors(num_spec).map(hexToRgbArr);

    } else {
        clrArr = clrOut;
    }

    var clst = [];
    for (var c = 0; c < clrArr.length; c++) {
        if (rchoose == 'rgb255') {
            let res = strFormat.replace(/X/, clrArr[c][0]);
            res = res.replace(/X/, clrArr[c][1]);
            res = res.replace(/X/, clrArr[c][2]);
            clst.push(' ' + res);
        } else if (rchoose == 'rgb1') {
            let res = strFormat.replace(/X/, (clrArr[c][0] / 255).toFixed(2));
            res = res.replace(/X/, (clrArr[c][1] / 255).toFixed(2));
            res = res.replace(/X/, (clrArr[c][2] / 255).toFixed(2));
            clst.push(' ' + res);
        } else if (rchoose == 'cmyk') {
            let tmp = rgbToCmyk(clrArr[c]);
            let res = strFormat.replace(/X/, tmp[0]);
            res = res.replace(/X/, tmp[1]);
            res = res.replace(/X/, tmp[2]);
            res = res.replace(/X/, tmp[3]);
            clst.push(' ' + res);

        } else if (rchoose == 'hex') {
            let res = strFormat.replace(/X/, rgbArrToHex(clrArr[c]));
            clst.push(' ' + res);

        } else if (rchoose == 'hue') {
            let tmp = rgbToHsl(rgbArrTorgb(clrArr[c]));
            let res = strFormat.replace(/X/, tmp[0]);
            res = res.replace(/X/, tmp[1]);
            res = res.replace(/X/, tmp[2]);
            clst.push(' ' + res);
        }
    }

    if (pyflag){
        //make into a string
        let radioscheme = document.getElementsByClassName('scheme-type');

        //also get the lightness, gradient smoothing, and diverging values (only gradient)
        if (radioscheme[0].checked) {
            clst = 'import matplotlib.colors as pltc<br /><br />carr = [' + clst.toString() + ' ]<br />cmap = pltc.ListedColormap(carr)';
        } else {
            clst = 'import matplotlib.colors as pltc<br /><br />carr = [' + clst.toString() + ' ]<br />cmap = pltc.LinearSegmentedColormap.from_list(\'cmap_name\', carr)';
        }

    }
    //
    //carr = 
    //cmap = pltc.LinearSegmentedColormap.from_list('cmap_name', carr)

    //TODO format: then print them to the screen in the designated column
    var output = document.getElementById('export-target')
    output.innerHTML = clst;
}


function refreshColor(elem) {
    let colid = elem.parentNode.parentNode.id;
    // console.log(colid.parentNode.children);  
    //get the current colors 
    let curClrs = structuredClone(undoArr.slice(-1)[0]) //DEEP COPY of array so undoArr remains unchanged

    //remove the one we're refreshing
    let delClr = colorValues(document.getElementsByClassName('grid-cell row-1 ' + colid)[0].style.backgroundColor);
    var index = -1;
    for (var i = 0; i < curClrs.length; i++) {
        if (delClr[0] == curClrs[i][0] && delClr[1] == curClrs[i][1] && delClr[2] == curClrs[i][2]) {
            index = i;
            break;
        }
    }

    if (index !== -1) {
        curClrs.splice(index, 1);
    }

    let genClrs = genCandidates(curClrs.map(rgb2lab), curClrs.length + 1).reverse();

    resetCol([genClrs[0][0], genClrs[0][1], genClrs[0][2]], colid)

}

function resetCol(rgb, colid) {
    //convenience fn to update a whole column
    var initRow = getInitRow(); 
    var rows = initRow + 5; 
    // console.log(document.getElementById(colid))

    // var locks = document.getElementsByClassName('lock');
    // var empty = [];
    // for (var i = 0; i < locks.length; i++) {
    //     if (locks[i].classList.contains('locked')) {
    //         empty.push(1);
    //     } else {
    //         empty.push(0);
    //     }
    // }
    // var rows = 6;
    if (document.getElementById(colid).children[1].children[0].classList.contains('locked')){
        var strow = initRow; 
        //TODO - actually this needs to be set to locked current undo value? 
    }
    else {
        var strow = 1; 
    }

    for (var row = strow; row < rows; row++) {
        let gridcell = document.getElementsByClassName('grid-cell row-' + row + ' ' + colid)[0];
        let convArr = toCB(rgb, Math.max(row - getInitRow(), 0));
        gridcell.style.backgroundColor = "rgb(" + convArr[0] + "," + convArr[1] + "," + convArr[2] + ")";
    }

    //update the color of the dropper (only if not locked/gradient)
    if (strow==1){
        var picker = cpickArr['cpick-' + colid];
        picker.setColor("rgb(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ")");
    }  

}

function addColor() {
    //run for adding a single new color
    //get the current colors 
    let curClrs = structuredClone(undoArr.slice(-1)[0]) //DEEP COPY of array so undoArr remains unchanged

    let genClrs = genCandidates(curClrs.map(rgb2lab), curClrs.length + 1).reverse();

    //make new column
    populateColor(...genClrs[0])

    document.getElementById('num_clrs').value++;

    updateUndo();

}

function genCandidates(locked_cands, num_clrs) {
    var cands = []; //list of candidates

    let minL = +document.getElementById('min_bright').value;
    let maxL = +document.getElementById('max_bright').value;

    let num_cands = 20; //will generate 20x number of colors as candidates

    //make the grid
    //number of l bins
    let num_l = Math.ceil((maxL - minL) / 5);
    //number of a and b bins
    let num_ab = Math.ceil(Math.sqrt(num_clrs * num_cands / num_l));

    //make this a grid and pull a random one from each grid section
    for (var l_bin = 0; l_bin < num_l; l_bin++) {
        for (var a_bin = 0; a_bin < num_ab; a_bin++) {
            for (var b_bin = 0; b_bin < num_ab; b_bin++) {
                //L range is then ...
                let lbinmin = minL + (maxL - minL) / num_l * l_bin;
                //same for the others
                let abinmin = 254 / num_ab * a_bin - 127;
                let bbinmin = 254 / num_ab * b_bin - 127;

                //random draw FROM THIS RANGE
                let l = Math.floor(Math.random() * ((maxL - minL) / num_l)) + lbinmin;
                let a = Math.floor(Math.random() * (254 / num_ab)) + abinmin;
                let b = Math.floor(Math.random() * (254 / num_ab)) + bbinmin;

                cands.push([l, a, b]);
            }
        }
    }

    return sortCandidates(cands, locked_cands, num_clrs);

}

function sortCandidates(cands, locked_cands, num_clrs) {
    //INPUTS MUST BE IN CIELAB FORMAT
    // console.log(locked_cands.map(lab2rgb))
    //get distances to sort the candidates
    // let num_clrs = +document.getElementById('num_clrs').value;
    // let min_dist = +document.getElementById('min_dist').value;

    var dists = calcDist(cands, cands);
    var med_dists = [];
    for (var i = 0; i < dists.length; i++) {
        med_dists.push(median(dists[i]));
    }

    var sorted_dists = sortIdx(med_dists)

    // console.log(sorted_dists.sortIndices)
    //sorts with the ones that are most different at the beginning of the array (due to reverse)
    var max_cands = sorted_dists.sortIndices.map(
        index => cands[index]).reverse();

    //first eliminate the most similar candidates to each of these. //update: don't do this it doesn't help
    // var max_cands = rmCloseNeighbors(sort_cands); 

    //SO at this point, max_cands is sorted and has removed the closest colors in full color vision
    //HOWEVER - because it's been exclusively in CIELAB the conversion can cause problems
    //also it hasn't accounted for deuteranopia
    //so: convert these to RGB, convert to deuter, and then convert back to CIELAB and use those values
    //to sort by highest minimum
    var max_rgb = max_cands.map(lab2rgb);
    var max_deuter = max_rgb.map(function (x) { return toCB(x, 1); });
    var max_deuterlab = max_deuter.map(rgb2lab);

    //by default, this is likely to result in "clumping" - similar colors have similar medians
    //so add one by one to the array and then remove the other candidates that are most similar
    //TODO: here is where you input the change to deal with STARTING with some colors (if locked): 
    if (locked_cands.length == 0) {
        var out_cands = [max_cands[0]]; //initialize output array with the most different one
        var out_deuterlab = [max_deuterlab[0]]; //initialize output array with the most different one
    } else {
        var out_cands = locked_cands;
        var locked_rgb = locked_cands.map(lab2rgb);
        var locked_deuter = locked_rgb.map(function (x) { return toCB(x, 1); });
        var out_deuterlab = locked_deuter.map(rgb2lab);
    }

    //calculate distance from the values added to the array
    //BUT force the locked ones to be maintained.
    for (var i = out_cands.length; i < num_clrs; i++) {
        // console.log(out_cands.map(lab2rgb))
        // dists = calcDist(max_cands, out_cands);
        dists = calcDist(max_deuterlab, out_deuterlab);
        //calculate highest minimum value! (farthest from other colors)
        let minlst = [];
        for (var j = 0; j < dists.length; j++) {
            minlst.push(Math.min(...dists[j]));
        }
        //get the highest min
        let maxval = Math.max(...minlst);

        out_cands.push(max_cands[minlst.indexOf(maxval)])
        out_deuterlab.push(max_deuterlab[minlst.indexOf(maxval)])
    }

    return out_cands.map(lab2rgb);
}

function randColor() {
    // for now just random color
    let r = Math.floor(Math.random() * 255)
    let g = Math.floor(Math.random() * 255)
    let b = Math.floor(Math.random() * 255)
    //return 'rgb(' + r.toString() + ', ' + g.toString() + ', ' + b.toString() + ')'
    //check brightness (in LAB space)
    let minL = +document.getElementById('min_bright').value;
    let maxL = +document.getElementById('max_bright').value;
    let labclr = rgb2lab([r, g, b]);

    let cutoff = 1.5;
    let tmp = Math.max(r, g, b) / Math.min(r, g, b);
    if (tmp < cutoff) { //try some numbers up to about 1.8
        labclr[0] = minL - 1;
    }

    while (minL > labclr[0] || maxL < labclr[0]) {
        r = Math.floor(Math.random() * 255)
        g = Math.floor(Math.random() * 255)
        b = Math.floor(Math.random() * 255)
        //check brightness (in LAB space)
        labclr = rgb2lab([r, g, b])
        //clear out if too gray
        tmp = Math.max(r, g, b) / Math.min(r, g, b);
        if (tmp < cutoff) { //try some numbers up to about 1.8
            labclr[0] = minL - 1;
        }
    }
    return [r, g, b];
}

function interpVals(curClrs, lockedVals) {
    //GRADIENT PROCESSING
    //get random colors for 2 ends of spectrum 
    //interpolate between them
    //locked colors
    var st_clrs = [];
    for (var i = 0; i < lockedVals.length; i++) {
        if (lockedVals[i] == 1) {
            st_clrs.push(curClrs[i]);
        }
    }

    while (st_clrs.length < 2) {
        //fill remainder w random color
        let tmp = randColor();

        if (st_clrs.length == 0) {
            st_clrs.push(tmp);
        }
        else {
            let dists = calcDist(st_clrs, [tmp]);
            // console.log(dists); 
            if (dists[0] > 40) {
                st_clrs.push(tmp);
            }
        }
        //force that random color to be a minimum distance from the starting color
    }

    let num_clrs = +document.getElementById('num_clrs').value;

    //now there should be two colors to have as ends of spectrum; convert to lab and generate mid points
    let lab_clrs = st_clrs.map(rgb2lab);

    var newL = interpolateArray([lab_clrs[0][0], lab_clrs[1][0]], num_clrs);
    var newa = interpolateArray([lab_clrs[0][1], lab_clrs[1][1]], num_clrs);
    var newb = interpolateArray([lab_clrs[0][2], lab_clrs[1][2]], num_clrs);

    var new_clrs = newL.map(function (e, i) {
        return lab2rgb([e, newa[i], newb[i]]);
    });

    return new_clrs;
}



function interpValsDiverging(curClrs, lockedVals) {
    //GRADIENT PROCESSING
    //get random colors for 2 ends of spectrum plus midpoint
    //interpolate between them
    //locked colors
    var st_clrs = [];
    let num_clrs = +document.getElementById('num_clrs').value;
    let locksum = lockedVals.reduce((partialSum, a) => partialSum + a, 0);
    var outLocks = Array(num_clrs).fill(0); //will fill this in later. TODO may need to toggle locks in here??

    //First: get existing colors and locations of those colors. 
    // if not locked in the middle need to treat middle as locked after first val
    let lockIdx = [];
    //get the colors and the locations of them
    for (var i = 0; i < lockedVals.length; i++) {
        if (lockedVals[i] == 1) {
            st_clrs.push(curClrs[i]);
            lockIdx.push(i);
        }
    }
    let origLocks = [...lockIdx];
    if (locksum==0) {
        st_clrs.push(randColor()); //need to set a value for no locks version to start generating, then proceed...
    }

    // console.log('locks', lockIdx, Math.max(lockIdx))

    //define the midpoint and the ends. 
    let setpoints = [0, Math.floor(num_clrs / 2), Math.floor(num_clrs / 2) * 2]; 
    let setbool = []; 
    //are these points already locked? 
    for (var pt=0; pt<setpoints.length; pt++){
        // console.log(setpoints[pt], lockIdx.includes(setpoints[pt]))
        setbool.push(lockIdx.includes(setpoints[pt]));
    }
    //for each of the ends: what is the closest locked value to the ends that is NOT the midpoint? 
    if (!setbool[0]){
        let ep = lockIdx.find(el => el < setpoints[1]);
        //reset that value to be end point
        var index = lockIdx.indexOf(ep);
        // console.log(ep, index)
        if (index !== -1) {
            lockIdx[index] = setpoints[0]; 
            setbool[0] = true; 
        } 
    }
    if (!setbool[setbool.length-1]) {
        //need to reverse the list first for this to work.
        lockIdx.reverse(); 
        let ep = lockIdx.find(el => el > setpoints[1]);
        //reset that value to be end point
        var index = lockIdx.indexOf(ep);
        // console.log(ep, index)
        if (index !== -1) {
            lockIdx[index] = setpoints[setpoints.length-1];
            setbool[setbool.length-1] = true; 
        }
        lockIdx.reverse(); 
    }
    //for the midpoint: 
    //if not locked and 2 locks and both locks not dealt with (aka it's closer to middle than end), lock it.
    // otherwise, if not locked but there are 3+ locks, lock it anyway
    let setsum = setbool.reduce((partialSum, a) => partialSum + a, 0);
    if (!setbool[1] & locksum == 2 & setsum != locksum) {
        //find index of midpoint...which here just means is left or right end the one I'm clamping
        //so I can hard code to make this easier.
        if (lockIdx[0]==0){
            lockIdx[1] = setpoints[1]; 
        } else {
            lockIdx[0] = setpoints[1]; 
        }
        setbool[1] = true; 
    }
    else if (!setbool[1] & locksum >= 3) {
        let ins = lockIdx.find(el => el > setpoints[1]);
        var index = lockIdx.indexOf(ins); 
        if (index == -1){
            index = lockIdx.length-1; 
        }
        lockIdx.splice(index, 0, setpoints[1]);
        setbool[1] = true; 
        st_clrs.splice(index, 0, curClrs[setpoints[1]]);
    }

    // console.log('set', setbool, setpoints)
    // console.log('newidx', lockIdx, st_clrs)
    // console.log('map', )
    //fill in set point colors if there aren't enough, then reorder. 
    //only needs to generate color if not all set points are set and only base on set points.
    //use the known set points to index into the start colors and use those to generate the remaining points
    // console.log(st_clrs.length, st_clrs[0])
    let tmp_st = indexByBool(setpoints, setbool).map(i => lockIdx.indexOf(i)); 
    let tmpIdx = lockIdx.concat(indexByBool(setpoints, setbool.map(i => !i))); 
    tmpIdx.sort((a, b) => a - b);
    // console.log(tmpIdx)
    if (tmp_st.length<3){
        //generate additional set points here
        // console.log(tmp_st.map(i => rgb2lab(st_clrs[i]))); 
        let tmp_clrs = genCandidates(tmp_st.map(i => rgb2lab(st_clrs[i])), 9); //minimal generate would be 3
        //to introduce a little more randomness here...overgenerate and then random pick.
        tmp_clrs = tmp_clrs.slice(tmp_st.length); //ignore the starting colors
        shuffle(tmp_clrs); 
        let ci = 0; 
        // console.log('tmp', tmp_st, tmp_clrs)
        for (var j=0; j<setbool.length; j++){
            //deal with no locks case
            if (j==0 & locksum==0){
                // console.log('hmm')
                continue
            }
            if (!setbool[j]){ //if you need to add in a color...
                var index = tmpIdx.indexOf(setpoints[j]);
                st_clrs.splice(index, 0, tmp_clrs[ci]);
                ci++; 
                // console.log('pt', setpoints[j], 'ind', index, 'ci', ci, st_clrs.length)
            }
        }
    }
    // console.log(st_clrs.length, st_clrs, tmpIdx)

    //make sure the two ends are well separated in color (only changes ends that weren't locked)
    st_clrs = separateEnds(st_clrs, !setbool[0], !setbool[2], tmpIdx.indexOf(setpoints[1]));

    //now control lightness on either end
    let lab_clrs = st_clrs.map(rgb2lab);

    if (document.getElementById('lightcorrect').checked) {
        //if only one locked and it's an endpoint, force that one, otherwise it's treated as a sort of smoothing. 
        if (setbool[0] != setbool[2]) {
            lab_clrs[lab_clrs.length - 1][0] = lab_clrs[0][0];
        } else {
            //update lightness -- automatically sets them to the average of the two endpoints.
            lab_clrs[0][0] = (lab_clrs[0][0] + lab_clrs[lab_clrs.length - 1][0]) / 2;
            lab_clrs[lab_clrs.length - 1][0] = (lab_clrs[0][0] + lab_clrs[lab_clrs.length - 1][0]) / 2;
        }
    }

    //NOW all of the setup is in place to do interp between these 3 pts either linear or bezier 
    //divide arrays in half
    let rgb_clrs = lab_clrs.map(lab2rgb);

    // console.log('slice', lab_clrs.slice(0, tmpIdx.indexOf(setpoints[1])+1))
    let lockLocs1 = tmpIdx.slice(0, tmpIdx.indexOf(setpoints[1]) + 1);
    let new_clrs1 = doInterp(rgb_clrs.slice(0, tmpIdx.indexOf(setpoints[1]) + 1), Math.ceil(num_clrs / 2), lockLocs1)
    
    
    let lockLocs2 = tmpIdx.slice(tmpIdx.indexOf(setpoints[1]));
    lockLocs2 = lockLocs2.map(i => i - setpoints[1]);
    // console.log(lockLocs2);
    let new_clrs2 = doInterp(rgb_clrs.slice(tmpIdx.indexOf(setpoints[1])), Math.ceil(num_clrs / 2), lockLocs2)

    const new_clrs = new_clrs1.concat(new_clrs2.slice(1));

    // console.log(new_clrs)
    //get the locks
    for (var i=0; i<lockIdx.length; i++) {
        outLocks[lockIdx[i]] = 1; 
    }

    return [new_clrs, outLocks];
}

function separateEnds(clrs, free0, free1, midPos) {
    //diverging colormaps: push the two end colors apart in hue/chroma.
    //distance is measured in the a*b* plane because lightness of the ends is often
    //equalized afterwards (lightness correction / forced endpoints).
    //clrs are rgb; free0/free1 say whether each end was generated (and so may be replaced).
    const minSep = 80;      //required a*b* distance between the two ends
    const minFromMid = 25;  //each end must also stand out from the midpoint (deltaE)
    const nTries = 300;

    let last = clrs.length - 1;
    if (!free0 && !free1) {
        return clrs; //both ends chosen by the user
    }

    let abDist = function (c1, c2) {
        let l1 = rgb2lab(c1), l2 = rgb2lab(c2);
        return Math.hypot(l1[1] - l2[1], l1[2] - l2[2]);
    };
    let okFromMid = function (c) {
        return midPos <= 0 || midPos >= last || deltaE(rgb2lab(c), rgb2lab(clrs[midPos])) >= minFromMid;
    };

    if (abDist(clrs[0], clrs[last]) >= minSep && okFromMid(clrs[0]) && okFromMid(clrs[last])) {
        return clrs; //already far enough apart
    }

    //replace the end that is free (if both are free, keep the left one and re-pick the right)
    let replaceIdx = free1 ? last : 0;
    let anchor = clrs[replaceIdx == last ? 0 : last];

    let best = clrs[replaceIdx];
    let bestDist = abDist(best, anchor);
    let good = [];
    for (let k = 0; k < nTries; k++) {
        let c = randColor();
        if (!okFromMid(c)) {
            continue;
        }
        let d = abDist(c, anchor);
        if (d >= minSep) {
            good.push(c);
        }
        if (d > bestDist) {
            best = c;
            bestDist = d;
        }
    }

    let out = clrs.slice();
    //pick randomly among the sufficiently-far candidates to keep variety; otherwise take the farthest
    out[replaceIdx] = good.length > 0 ? good[Math.floor(Math.random() * good.length)] : best;
    return out;
}

function doInterp(clrArr, num_clrs, lockLocs){
    //decides whether to do bezier or linear depending on input
    //do rgb as input color type bc of bezier/chroma handling
    //lockLocs is like [0, 1, 4]
    if (clrArr.length==2){
        //linear interp
        let lab_clrs = clrArr.map(rgb2lab);
        return interp2color(lab_clrs[0], lab_clrs[1], num_clrs);

    } else {
        //bezier interpolated colors w smoothing
        var lockiNorm = [];
        for (var i = 0; i < lockLocs.length; i++) {
            lockiNorm.push((lockLocs[i] / (lockLocs[lockLocs.length-1])));
        }

        //having gotten location of locked colors now use that to set the locations in the domain
        // ex: chroma.bezier(['yellow', 'lightgreen', '008ae5']).scale().domain([0, .25, 1])
        var interp_clrs = chroma.bezier(clrArr).scale().colors(num_clrs)
        interp_clrs = chroma.scale(interp_clrs).domain(lockiNorm).colors(num_clrs);
        //linearly interpolated colors
        var light_clrs = chroma.scale(clrArr).domain(lockiNorm).colors(num_clrs)//
        // console.log(light_clrs)

        //average these two together to end up less grayish - do not bother with lightness correction unless checked
        var new_clrs = [];
        let smoothval = +document.getElementById('smoothing').value;
        for (var i = 0; i < num_clrs; i++) {
            new_clrs.push(chroma.average([light_clrs[i], interp_clrs[i]], 'rgb', [(100 - smoothval) / 100, smoothval / 100]));
        }

        if (document.getElementById('lightcorrect').checked) {
            //update lightness -- I don't like how chroma does it so I convert to lab, get minimum and maximum end, and scale in between
            new_clrs = correctLight(new_clrs);
        }

        return new_clrs.map(hexToRgbArr); 
    }
}


function interp2color(clr1, clr2, num_clrs){
    //input colors in lab format

    var newL = interpolateArray([clr1[0], clr2[0]], num_clrs);
    var newa = interpolateArray([clr1[1], clr2[1]], num_clrs);
    var newb = interpolateArray([clr1[2], clr2[2]], num_clrs);

    var new_clrs = newL.map(function (e, i) {
        return lab2rgb([e, newa[i], newb[i]]);
    });

    return new_clrs;
}

function interpolateArray(data, fitCount) {

    var linearInterpolate = function (before, after, atPoint) {
        return before + (after - before) * atPoint;
    };

    var newData = new Array();
    var springFactor = new Number((data.length - 1) / (fitCount - 1));
    newData[0] = data[0]; // for new allocation
    for (var i = 1; i < fitCount - 1; i++) {
        var tmp = i * springFactor;
        var before = new Number(Math.floor(tmp)).toFixed();
        var after = new Number(Math.ceil(tmp)).toFixed();
        var atPoint = tmp - before;
        newData[i] = linearInterpolate(data[before], data[after], atPoint);
    }
    newData[fitCount - 1] = data[data.length - 1]; // for new allocation
    return newData;
};


function interpMulti(curClrs, lockedVals) {
    //TODO deal with locking??
    //GRADIENT PROCESSING
    //this one assumes at least 3 values are checked. Therefore, it will do the following: 
    //Remember the checked colors
    //Do a Bezier interpolation between them in each dimension to smooth the curves
    //Do a lightness correction
    //average the Bezier and lightness correction
    //then figure out which colors are closest to original locked colors and check those boxes
    let num_clrs = +document.getElementById('num_clrs').value;
    var st_clrs = indexByBool(curClrs, lockedVals);

    var outLocks = Array(+document.getElementById('num_clrs').value).fill(0);
    var indexedLocks = indexByBool([...Array(lockedVals.length).keys()], lockedVals);
    indexedLocks[0] = 0; //force first one to be locked
    indexedLocks[indexedLocks.length - 1] = lockedVals.length - 1; //force last locked
    // console.log(lockedVals, indexedLocks)
    var lockiNorm = []; 
    for (var i = 0; i < indexedLocks.length; i++) {
        outLocks[indexedLocks[i]] = 1;
        lockiNorm.push((indexedLocks[i]/(lockedVals.length-1)));
    }
    console.log(lockiNorm, st_clrs)

    //bezier interpolated colors
    //having gotten location of locked colors now use that to set the locations in the domain
    // chroma.bezier(['yellow', 'lightgreen', '008ae5']).scale().domain([0, .25, 1])
    // var interp_clrs = chroma.bezier(st_clrs).scale().colors(num_clrs); //original
    var interp_clrs = chroma.bezier(st_clrs).scale().colors(num_clrs)//.domain([lockiNorm]).colors(num_clrs);
    // console.log(interp_clrs)
    // console.log(chroma.scale(interp_clrs).domain(lockiNorm).colors(num_clrs))
    interp_clrs = chroma.scale(interp_clrs).domain(lockiNorm).colors(num_clrs); 
    //linearly interpolated colors
    var light_clrs = chroma.scale(st_clrs).domain(lockiNorm).colors(num_clrs)// 
    console.log(light_clrs)

    //average these two together to end up less grayish - do not bother with lightness correction unless checked
    var new_clrs = [];
    let smoothval = +document.getElementById('smoothing').value;
    for (var i = 0; i < num_clrs; i++) {
        new_clrs.push(chroma.average([light_clrs[i], interp_clrs[i]], 'rgb', [(100 - smoothval) / 100, smoothval / 100]));
    }
    if (document.getElementById('lightcorrect').checked) {
        //update lightness -- I don't like how chroma does it so I convert to lab, get minimum and maximum end, and scale in between
        new_clrs = correctLight(new_clrs);
    }

    // console.log(outLocks)
    // console.log(indexByBool([...Array(lockedVals.length).keys()], lockedVals))
    
    //previous method for lock output: 
    //get nearest value to each original color
    // var near_idx = [];
    // for (var i = 0; i < st_clrs.length; i++) {
    //     //get distance to each of the colors
    //     let distTmp = [];
    //     for (var j = 0; j < new_clrs.length; j++) {
    //         distTmp.push(chroma.deltaE(st_clrs[i], new_clrs[j]))
    //     }
    //     //make minimum distance part of near idx to be checked
    //     near_idx.push(distTmp.indexOf(Math.min(...distTmp)))
    // }

    //new method for lock output: 
    //preserve all locks EXCEPT the first and last ones which move to endpoint.
    return [new_clrs.map(hexToRgbArr), outLocks];

    //calculate the nearest values to the starting colors and check those boxes

}

function interpDiverging(){
    console.log("Ahhhh")
    //treat as interpMulti or regular but with set point at midpoint and lightness forcing on both ends
}

function forceEndLightness(rgbArr, diverging) {
    //pin the lightness of the gradient ends to the min/max lightness settings.
    //the darker end goes to min, the lighter end to max (diverging: ends vs midpoint).
    //colors in between are shifted by a linearly blended offset, so the shape of the
    //lightness curve (including any lightness correction) is preserved.
    let minL = +document.getElementById('min_bright').value;
    let maxL = +document.getElementById('max_bright').value;
    let lab = rgbArr.map(rgb2lab);
    let n = lab.length;
    let targets = new Array(n); //target L for each color, filled per segment

    let shiftSegment = function (i0, i1, t0, t1) {
        let d0 = t0 - lab[i0][0];
        let d1 = t1 - lab[i1][0];
        for (let i = i0; i <= i1; i++) {
            let t = (i1 == i0) ? 0 : (i - i0) / (i1 - i0);
            targets[i] = lab[i][0] + d0 * (1 - t) + d1 * t;
        }
    };

    if (diverging && n >= 3) {
        let mid = Math.floor(n / 2);
        let endAvg = (lab[0][0] + lab[n - 1][0]) / 2;
        //midpoint lighter than the ends -> dark ends, light middle (and vice versa)
        let endT = lab[mid][0] >= endAvg ? minL : maxL;
        let midT = lab[mid][0] >= endAvg ? maxL : minL;
        shiftSegment(0, mid, endT, midT);
        shiftSegment(mid, n - 1, midT, endT);
    } else {
        //keep the existing direction of the gradient
        if (lab[0][0] <= lab[n - 1][0]) {
            shiftSegment(0, n - 1, minL, maxL);
        } else {
            shiftSegment(0, n - 1, maxL, minL);
        }
    }

    return lab.map(function (c, i) {
        let L = Math.max(0, Math.min(100, targets[i]));
        return labToRgbInGamut([L, c[1], c[2]]);
    });
}

function labToRgbInGamut(lab) {
    //lab2rgb clips out-of-gamut colors, which changes their lightness.
    //reduce chroma (keeping hue) until the color round-trips with the requested L.
    let a = lab[1], b = lab[2];
    let rgb = lab2rgb(lab);
    for (let k = 0; k < 30 && Math.abs(rgb2lab(rgb)[0] - lab[0]) > 0.5; k++) {
        a *= 0.9;
        b *= 0.9;
        rgb = lab2rgb([lab[0], a, b]);
    }
    return rgb.map(Math.round);
}

function correctLight(hexClrArr) {
    //convert hex to lab
    let labClr = []
    for (var i = 0; i < hexClrArr.length; i++) {
        labClr.push(rgb2lab(hexToRgbArr(hexClrArr[i])));
    }
    //interpolate L values between beginning and end of array
    let newL = interpolateArray([labClr[0][0], labClr[labClr.length - 1][0]], hexClrArr.length);

    var newArr = [];
    for (var i = 0; i < hexClrArr.length; i++) {
        let tmpClr = lab2rgb([newL[i], labClr[i][1], labClr[i][2]]);

        // console.log([Math.round(tmpClr[0]), Math.round(tmpClr[1]), Math.round(tmpClr[2])]);
        // console.log(rgbArrToHex([Math.round(tmpClr[0]), Math.round(tmpClr[1]), Math.round(tmpClr[2])]))
        newArr.push(rgbArrToHex([Math.round(tmpClr[0]), Math.round(tmpClr[1]), Math.round(tmpClr[2])]))
    }
    // console.log(newArr)

    return newArr
}


function indexOfMax(arr) {
    // console.log('hello')
    // console.log(arr)
    if (arr.length === 0) {
        return -1;
    }

    var max = arr[0];
    var maxIndex = 0;

    for (var i = 1; i < arr.length; i++) {
        if (arr[i] > max) {
            maxIndex = i;
            max = arr[i];
            // console.log(max)
        }
    }

    return maxIndex;
}

function validBright(elem) {
    // console.log('bright')
    let minL = +document.getElementById('min_bright').value; //numbers, not strings ("9" > "10" as text)
    let maxL = +document.getElementById('max_bright').value;
    let mingap = 5;

    //also reset if out of range, which is allowed manually but not clicking
    if (minL > 100 - mingap) {
        document.getElementById('min_bright').value = 100 - mingap;
    }
    if (maxL > 100) {
        document.getElementById('max_bright').value = 100;
    }
    if (minL < 0) {
        document.getElementById('min_bright').value = 0;
    }
    if (maxL < mingap) {
        document.getElementById('max_bright').value = mingap;
    }

    if (minL >= (maxL - mingap)) {
        //if the calling element is max, then change min; if the calling element is min, then change max
        //require at least 10 between them
        let e = document.getElementById(elem.id)

        if (elem.id.includes('max')) {
            document.getElementById('min_bright').value = +e.value - mingap;
        } else if (elem.id.includes('min')) {
            document.getElementById('max_bright').value = +e.value + mingap;
        }
    }
}

function getColId() {
    var e = document.getElementById("color-grid");
    //get number of children so you know what column number you're on
    // let num = e.childElementCount - 1;
    //cycle over the child elements until you find an unused number 
    // (number just has to be unique)
    let numArr = [];

    for (var i = 0; i < e.children.length; i++) {
        numArr.push(+e.children[i].id.split('col-')[1]);
    }
    numArr.sort(function (a, b) {
        return a - b;
    });
    let num = -1
    for (var i = 0; i < numArr.length; i++) {
        if (numArr[i] != i) {
            //skipped value
            num = i;
            break;
        }
    }
    if (num == -1) {
        num = numArr.length;
    }
    return num;
}

function lockToggle(elem) {
    if (elem.classList.contains('locked')) {
        elem.classList.remove('locked');
    } else {
        elem.classList.add('locked');
    }
}

function getLocked() {
    var locks = document.getElementsByClassName('lock');
    var empty = [];
    for (var i = 0; i < locks.length; i++) {
        if (locks[i].classList.contains('locked')) {
            empty.push(1);
        } else {
            empty.push(0);
        }
    }

    return empty;
}

function unlockAll() {
    var locks = document.getElementsByClassName('lock');

    for (var i = 0; i < locks.length; i++) {
        if (locks[i].classList.contains('locked')) {
            locks[i].classList.remove('locked');
        }
    }
}

function checkMinWidth() {
    var e = document.getElementById("color-grid");
    let countCol = document.getElementsByClassName('row-2');

    if (countCol.length > 3) {

        let min_width = 60; //px. //use known button size to set min width
        let max_cols = e.offsetWidth / min_width;
        if (max_cols < countCol.length) {
            // console.log('STOP')
            document.getElementById('add-color').disabled = true;
        } else {
            document.getElementById('add-color').disabled = false;
        }
        // console.log(parseFloat(getComputedStyle(e).fontSize) * 2);
        // console.log('min', min_width, max_cols)
        // console.log(e.offsetWidth, e.offsetLeft)
    } else {
        //few columns (e.g. grid just cleared to rebuild): always room to add more
        document.getElementById('add-color').disabled = false;
    }
}

function populateColor(r, g, b) {
    var e = document.getElementById("color-grid");

    checkMinWidth();

    if (document.getElementById('add-color').disabled) {
        document.getElementById('num_clrs').value = document.getElementsByClassName('row-0').length;
        return;
    }

    //get number of children so you know what column number you're on
    // let num = e.childElementCount - 1;
    //cycle over the child elements until you find an unused number 
    // (number just has to be unique)
    let num = getColId();
    var col = document.createElement('div');
    col.draggable = true;
    col.id = "col-" + num.toString(); //TODO may need different unique identifier here to accomodate moving columns 
    e.appendChild(col);

    // const row_lbls = ['Full color', 'Deuteranopia', 'Protanopia', 'Tritanopia'];
    //make buttons at top
    var cell = document.createElement('div');
    //name each cell so normal, extras get 
    cell.className = "grid-cell row-0 col-" + num.toString();

    // var butt = document.createElement('button');
    // butt.innerHTML = '&#x1F512'; //lock color
    // butt.className = 'lock';
    // butt.addEventListener('click', function () {
    //     lockToggle(this); 
    //     //update the global list of locked values (replace the last one)
    //     //only save locked setup for the last version of each? 
    //     lockArr.splice(lockArr[undoIdx], 1, getLocked());
    // }); 
    // //todo add button action for all of these
    // cell.appendChild(butt);

    var buttz = document.createElement('button');
    // buttz.innerHTML = '&#x1F503'; //refresh this color only
    buttz.classList.add('refresh')
    buttz.classList.add('btn')
    buttz.addEventListener('click', function () {
        refreshColor(this);
        updateUndo();
    });
    cell.style.alignSelf = "center";

    cell.appendChild(buttz);

    cell.style.flexBasis = '2em';
    col.appendChild(cell);

    var initRows = getInitRow();
    var rows = initRows + 5; 
    // var radios = document.getElementsByClassName('scheme-type'); 
    // if (radios[0].checked){
    //     var initRows = 1; //number of rows to subtract (was 1)
    //     var rows = 6;
    // }
    // else {
    //     var initRows = 2; //number of rows to subtract updated for additional row/split in gradient version
    //     var rows = 7;
    // }
    

    for (var row = 1; row < rows; row++) {
        var cell = document.createElement('div');
        //name each cell so normal, extras get 
        cell.className = "grid-cell row-" + row.toString() + " col-" + num.toString();


        if (row == 1) {
            cell.style.backgroundColor = "rgb(" + r + "," + g + "," + b + ")";
            // cell.style.flexBasis = '4em';
            if (initRows==1) {
                cell.classList.add('tall');
            }
            else {
                cell.classList.add('medium');
            }

            var butt = document.createElement('button');
            // butt.innerHTML = '&#x1F512'; //lock color
            butt.className = 'lock';
            butt.classList.add('btn')
            butt.addEventListener('click', function () {
                lockToggle(this);
                //update the global list of locked values (replace the last one)
                //only save locked setup for the last version of each? 
                lockArr.splice(lockArr[undoIdx], 1, getLocked());
            });

            cell.appendChild(butt);

            var cpick = document.createElement('button');
            cpick.id = 'cpick-target' + col.id;
            // cpick.innerHTML = 'c';
            cell.appendChild(cpick)
        }
        else {
            let convArr = toCB([r, g, b], row - initRows);
            cell.style.backgroundColor = "rgb(" + convArr[0] + "," + convArr[1] + "," + convArr[2] + ")";
            // cell.style.flexBasis = '2em';
            cell.classList.add('short');
        }
        col.appendChild(cell);
    }

    //move trash can
    cell = document.createElement('div');
    var buttzz = document.createElement('button');
    // buttzz.innerHTML = '&#x1F5D1'; //delete color
    buttzz.classList.add('trash')
    buttzz.classList.add('btn')
    // buttzz.id = 'delete-'+col.id;
    // buttzz.onclick = deleteColor;
    buttzz.addEventListener('click', function () {
        var savelock = getLocked(); //this is mostly to make sure last col is checked!
        this.parentNode.parentNode.remove();
        document.getElementById('num_clrs').value--;
        delete cpickArr['cpick-' + col.id]
        lockArr[undoIdx] = savelock; //re-up this.
        updateUndo();
        checkMinWidth();
    });

    cell.style.alignSelf = "center";

    cell.appendChild(buttzz);

    col.appendChild(cell);

    //style table
    col.style.display = 'flex';
    col.style.flexDirection = 'column';
    col.style.flexBasis = '6em';
    // col.style.width = '3em'
    col.style.gap = '3px';

    let rgb = rgbToHex(document.getElementsByClassName('grid-cell row-1 ' + col.id)[0].style.backgroundColor);
    // let color = rgbToHex(rgb.style.backgroundColor);
    const cpicker = new Alwan('#cpick-target' + col.id, {
        id: 'cpick-' + col.id,
        color: rgb,
        // preset: false, //manually style the button if false
        position: 'top-center',
        opacity: false,
        margin: 0,
        float: 'right',
        singleInput: false
    });

    cpicker.on("color", (color) => {
        // gridcell.style.backgroundColor = color.rgb;
        for (var row = 1; row < rows; row++) {

            let gridcell = document.getElementsByClassName('grid-cell row-' + row + ' ' + col.id)[0];
            let rgba = colorValues(color.rgb);
            let convArr = toCB([rgba[0], rgba[1], rgba[2]], Math.max(row - getInitRow(), 0));
            gridcell.style.backgroundColor = "rgb(" + convArr[0] + "," + convArr[1] + "," + convArr[2] + ")";
        }
    });

    cpicker.on('close',
        //only record an undo step if a color actually changed (the picker also fires
        //'close' when it's created, which used to add a duplicate undo step per new column)
        () => { if (gridChangedSinceUndo()) { updateUndo(); } }
    )

    cpickArr['cpick-' + col.id] = cpicker;

    //move the button over
    document.getElementById('cpick-target' + col.id).style.float = 'right';

    //check if the add button needs to be disabled
    checkMinWidth();
}

function gridChangedSinceUndo() {
    //true if the top-row colors differ from the current undo state
    let cur = [...document.getElementById('color-grid').children].map(col =>
        colorValues(col.children[1].style.backgroundColor).slice(0, 3).map(Math.round).join(','));
    let saved = (undoArr[undoIdx] || []).map(c => c.map(Math.round).join(','));
    return cur.length != saved.length || cur.some((c, i) => c != saved[i]);
}

function getInitRow(){
    //number of rows to subtract updated for additional row/split in gradient version
    var radios = document.getElementsByClassName('scheme-type'); 
    if (radios[0].checked) {
        return 1;
    }
    else {
        return 2;
    }
}




//COLOR CONVERSION AND PROCESSING
function calcDist(clrArr1, clrArr2) {
    //distance between any two color arrays in CIELAB format

    var cdist = []

    for (var i = 0; i < clrArr1.length; i++) {
        cdist.push([]);
        //todo this is non symmetrical why
        for (var j = 0; j < clrArr2.length; j++) {
            cdist[i].push(Math.min(deltaE(clrArr1[i], clrArr2[j]), deltaE(clrArr2[j], clrArr1[i])));
        }
    }
    return cdist
}

function sortIdx(toSort) {
    for (var i = 0; i < toSort.length; i++) {
        toSort[i] = [toSort[i], i];
    }
    toSort.sort(function (left, right) {
        return left[0] < right[0] ? -1 : 1;
    });
    toSort.sortIndices = [];
    for (var j = 0; j < toSort.length; j++) {
        toSort.sortIndices.push(toSort[j][1]);
        toSort[j] = toSort[j][0];
    }
    return toSort;
}



function median(numbers) {
    const sorted = Array.from(numbers).sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);

    if (sorted.length % 2 === 0) {
        return (sorted[middle - 1] + sorted[middle]) / 2;
    }

    return sorted[middle];
}


function toCB(rgbArr, cbType) {
    //where colorblindness type is 0 (normal), 1 (deut), 2 (prot), 3 (trit), 4 (gray)
    //colorblind matrices (Machado et al 2009)
    let deut = [[0.367322, 0.280085, -0.01182], [0.860646, 0.672501, 0.04294], [-0.227968, 0.047413, 0.968881]]; //most common - green blind
    let prot = [[0.152286, 0.114503, -0.003882], [1.052583, 0.786281, -0.048116], [-0.204868, 0.099216, 1.051998]]; //next most common - red blind
    let trit = [[1.255528, -0.078411, 0.004733], [-0.076749, 0.930809, 0.691367], [-0.178779, 0.147602, 0.3039]]; //least common - blue blind
    //matrix multiplication

    //right now assume no translation, just return value
    if (cbType == 0) {
        return rgbArr;
    } else if (cbType == 1) {
        //console.log('convert to deut');
        let outval = mjdot(rgbArr, deut);
        return [Math.round(Math.max(0, Math.min(255, outval[0]))),
        Math.round(Math.max(0, Math.min(255, outval[1]))),
        Math.round(Math.max(0, Math.min(255, outval[2])))];
    }
    else if (cbType == 2) {
        //console.log('convert to prot');
        let outval = mjdot(rgbArr, prot);
        return [Math.round(Math.max(0, Math.min(255, outval[0]))),
        Math.round(Math.max(0, Math.min(255, outval[1]))),
        Math.round(Math.max(0, Math.min(255, outval[2])))];
    }
    else if (cbType == 3) {
        //console.log('convert to trit');
        let outval = mjdot(rgbArr, trit);
        return [Math.round(Math.max(0, Math.min(255, outval[0]))),
        Math.round(Math.max(0, Math.min(255, outval[1]))),
        Math.round(Math.max(0, Math.min(255, outval[2])))];
    }
    else if (cbType == 4) {
        //convert to grayscale
        const r = rgbArr[0] * .3; // ------> Red is low
        const g = rgbArr[1] * .59; // ---> Green is high
        const b = rgbArr[2] * .11; // ----> Blue is very low

        const gray = Math.round(r + g + b);
        // console.log(gray)
        return [gray, gray, gray]
    }
}

function mjdot(rgbArr, cbarr) {
    var output = [];
    for (var i = 0; i < 3; i++) { //row
        //console.log(cbarr[i]);
        output[i] = cbarr[0][i] * rgbArr[0] + cbarr[1][i] * rgbArr[1] + cbarr[2][i] * rgbArr[2];
    }
    //console.log(output);
    return output;
}


// Define the basic CIELAB conversion functions
// from https://github.com/antimatter15/rgb-lab/blob/master/color.js 
// the following functions are based off of the pseudocode
// found on www.easyrgb.com

function lab2rgb(lab) {
    var y = (lab[0] + 16) / 116,
        x = lab[1] / 500 + y,
        z = y - lab[2] / 200,
        r, g, b;

    x = 0.95047 * ((x * x * x > 0.008856) ? x * x * x : (x - 16 / 116) / 7.787);
    y = 1.00000 * ((y * y * y > 0.008856) ? y * y * y : (y - 16 / 116) / 7.787);
    z = 1.08883 * ((z * z * z > 0.008856) ? z * z * z : (z - 16 / 116) / 7.787);

    r = x * 3.2406 + y * -1.5372 + z * -0.4986;
    g = x * -0.9689 + y * 1.8758 + z * 0.0415;
    b = x * 0.0557 + y * -0.2040 + z * 1.0570;

    r = (r > 0.0031308) ? (1.055 * Math.pow(r, 1 / 2.4) - 0.055) : 12.92 * r;
    g = (g > 0.0031308) ? (1.055 * Math.pow(g, 1 / 2.4) - 0.055) : 12.92 * g;
    b = (b > 0.0031308) ? (1.055 * Math.pow(b, 1 / 2.4) - 0.055) : 12.92 * b;

    return [Math.max(0, Math.min(1, r)) * 255,
    Math.max(0, Math.min(1, g)) * 255,
    Math.max(0, Math.min(1, b)) * 255]
}


function rgb2lab(rgb) {
    var r = rgb[0] / 255,
        g = rgb[1] / 255,
        b = rgb[2] / 255,
        x, y, z;

    r = (r > 0.04045) ? Math.pow((r + 0.055) / 1.055, 2.4) : r / 12.92;
    g = (g > 0.04045) ? Math.pow((g + 0.055) / 1.055, 2.4) : g / 12.92;
    b = (b > 0.04045) ? Math.pow((b + 0.055) / 1.055, 2.4) : b / 12.92;

    x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
    y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.00000;
    z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;

    x = (x > 0.008856) ? Math.pow(x, 1 / 3) : (7.787 * x) + 16 / 116;
    y = (y > 0.008856) ? Math.pow(y, 1 / 3) : (7.787 * y) + 16 / 116;
    z = (z > 0.008856) ? Math.pow(z, 1 / 3) : (7.787 * z) + 16 / 116;

    return [(116 * y) - 16, 500 * (x - y), 200 * (y - z)]
}


function hexToRgb(hex) {
    var result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : null;
}

function hexToRgbArr(hex) {
    var clr_rgb = hexToRgb(hex);
    return [clr_rgb['r'], clr_rgb['g'], clr_rgb['b']];
}

//add here: rgb to hex
function rgbToHex(rgb) {
    // Choose correct separator
    let sep = rgb.indexOf(",") > -1 ? "," : " ";
    // Turn "rgb(r,g,b)" into [r,g,b]
    rgb = rgb.substring(4).split(")")[0].split(sep);

    let r = (+rgb[0]).toString(16),
        g = (+rgb[1]).toString(16),
        b = (+rgb[2]).toString(16);

    if (r.length == 1)
        r = "0" + r;
    if (g.length == 1)
        g = "0" + g;
    if (b.length == 1)
        b = "0" + b;

    return "#" + r + g + b;
}

function rgbArrTorgb(rgb) {
    return "rgb(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ")";
}

function rgbToCmyk(rgb) {
    const r = rgb[0] / 255;
    const g = rgb[1] / 255;
    const b = rgb[2] / 255;

    const k = +(1 - Math.max(r, g, b)).toFixed(2);
    const c = +((1 - r - k) / (1 - k) || 0).toFixed(2);
    const m = +((1 - g - k) / (1 - k) || 0).toFixed(2);
    const y = +((1 - b - k) / (1 - k) || 0).toFixed(2);

    return [c, m, y, k];
}

function rgbArrToHex(rgb) {
    //console.log(rgb)
    let r = (+rgb[0]).toString(16),
        g = (+rgb[1]).toString(16),
        b = (+rgb[2]).toString(16);

    if (r.length == 1)
        r = "0" + r;
    if (g.length == 1)
        g = "0" + g;
    if (b.length == 1)
        b = "0" + b;

    // console.log(r+g+b)
    return "#" + r + g + b;
}

// calculate the perceptual distance between colors in CIELAB
// https://github.com/THEjoezack/ColorMine/blob/master/ColorMine/ColorSpaces/Comparisons/Cie94Comparison.cs

function deltaE(labA, labB) {
    var deltaL = labA[0] - labB[0];
    var deltaA = labA[1] - labB[1];
    var deltaB = labA[2] - labB[2];
    var c1 = Math.sqrt(labA[1] * labA[1] + labA[2] * labA[2]);
    var c2 = Math.sqrt(labB[1] * labB[1] + labB[2] * labB[2]);
    var deltaC = c1 - c2;
    var deltaH = deltaA * deltaA + deltaB * deltaB - deltaC * deltaC;
    deltaH = deltaH < 0 ? 0 : Math.sqrt(deltaH);
    var sc = 1.0 + 0.045 * c1;
    var sh = 1.0 + 0.015 * c1;
    var deltaLKlsl = deltaL / (1.0);
    var deltaCkcsc = deltaC / (sc);
    var deltaHkhsh = deltaH / (sh);
    var i = deltaLKlsl * deltaLKlsl + deltaCkcsc * deltaCkcsc + deltaHkhsh * deltaHkhsh;
    return i < 0 ? 0 : Math.sqrt(i);
}

function rgbToHsl(rgb) {
    // Choose correct separator
    let sep = rgb.indexOf(",") > -1 ? "," : " ";
    // Turn "rgb(r,g,b)" into [r,g,b]
    rgb = rgb.substring(4).split(")")[0].split(sep);

    // Make r, g, and b fractions of 1
    let r = rgb[0] / 255,
        g = rgb[1] / 255,
        b = rgb[2] / 255;

    // Find greatest and smallest channel values
    let cmin = Math.min(r, g, b),
        cmax = Math.max(r, g, b),
        delta = cmax - cmin,
        h = 0,
        s = 0,
        l = 0;
    // Calculate hue
    // No difference
    if (delta == 0)
        h = 0;
    // Red is max
    else if (cmax == r)
        h = ((g - b) / delta) % 6;
    // Green is max
    else if (cmax == g)
        h = (b - r) / delta + 2;
    // Blue is max
    else
        h = (r - g) / delta + 4;

    h = Math.round(h * 60);

    // Make negative hues positive behind 360°
    if (h < 0)
        h += 360;
    // Calculate lightness
    l = (cmax + cmin) / 2;

    // Calculate saturation
    s = delta == 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

    // Multiply l and s by 100
    s = +(s * 100).toFixed(1);
    l = +(l * 100).toFixed(1);

    // return " hsl(" + h + ", " + s + "%, " + l + "%)";
    return [h, s, l]
};

// return array of [r,g,b,a] from any valid color. if failed returns undefined
function colorValues(color) {
    if (color === '')
        return;
    if (color[0] === '#') {
        if (color.length < 7) {
            // convert #RGB and #RGBA to #RRGGBB and #RRGGBBAA
            color = '#' + color[1] + color[1] + color[2] + color[2] + color[3] + color[3] + (color.length > 4 ? color[4] + color[4] : '');
        }
        return [parseInt(color.substr(1, 2), 16),
        parseInt(color.substr(3, 2), 16),
        parseInt(color.substr(5, 2), 16),
        color.length > 7 ? parseInt(color.substr(7, 2), 16) / 255 : 1];
    }
    if (color.indexOf('rgb') === -1) {
        // convert named colors
        var temp_elem = document.body.appendChild(document.createElement('fictum')); // intentionally use unknown tag to lower chances of css rule override with !important
        var flag = 'rgb(1, 2, 3)'; // this flag tested on chrome 59, ff 53, ie9, ie10, ie11, edge 14
        temp_elem.style.color = flag;
        if (temp_elem.style.color !== flag)
            return; // color set failed - some monstrous css rule is probably taking over the color of our object
        temp_elem.style.color = color;
        if (temp_elem.style.color === flag || temp_elem.style.color === '')
            return; // color parse failed
        color = getComputedStyle(temp_elem).color;
        document.body.removeChild(temp_elem);
    }
    if (color.indexOf('rgb') === 0) {
        if (color.indexOf('rgba') === -1)
            color += ',1'; // convert 'rgb(R,G,B)' to 'rgb(R,G,B)A' which looks awful but will pass the regxep below
        return color.match(/[\.\d]+/g).map(function (a) {
            return +a
        });
    }
}
