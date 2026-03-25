// DOM Elements
const eSlider = document.getElementById('e-slider');
const eValue = document.getElementById('e-value');
const poiSlider = document.getElementById('poi-slider');
const poiValue = document.getElementById('poi-value');
const gValue = document.getElementById('g-value');

const lSlider = document.getElementById('l-slider');
const lValue = document.getElementById('l-value');
const dSlider = document.getElementById('d-slider');
const dValue = document.getElementById('d-value');

const fSlider = document.getElementById('f-slider');
const fValue = document.getElementById('f-value');
const sigmaInfo = document.getElementById('sigma-info');

const tSlider = document.getElementById('t-slider');
const tValue = document.getElementById('t-value');
const tauInfo = document.getElementById('tau-info');

const deltaLInfo = document.getElementById('delta-l');
const lateralStrainInfo = document.getElementById('lateral-strain');
const thetaInfo = document.getElementById('theta');

const warningBox = document.getElementById('warning-box');
const scenarioBtn = document.getElementById('scenario-1-btn');
const matSelect = document.getElementById('material-select');

// Physics state
let state = {
    E: 200, // GPa
    nu: 0.3, // Poisson's ratio
    G: 0, // GPa, calculated
    L: 6, // m
    d: 114, // mm
    F: 0, // kN
    T: 0, // kN*m
    yieldStress: 250 // MPa
};

// Colors
const normalColor = 0x3b82f6; // accent color
const warningColor = 0xef4444; // danger color

function calculateG() {
    state.G = state.E / (2 * (1 + state.nu));
    gValue.innerText = state.G.toFixed(2);
}

// Update DOM elements on input
function updateState() {
    state.E = parseFloat(eSlider.value);
    eValue.innerText = state.E;
    
    state.nu = parseFloat(poiSlider.value);
    poiValue.innerText = state.nu;
    
    state.L = parseFloat(lSlider.value);
    lValue.innerText = state.L;
    
    state.d = parseFloat(dSlider.value);
    dValue.innerText = state.d;
    
    state.F = parseFloat(fSlider.value);
    fValue.innerText = state.F;
    
    state.T = parseFloat(tSlider.value);
    tValue.innerText = state.T;

    calculateG();
    updatePhysics();
}

function updatePhysics() {
    // Convert units
    const E_Pa = state.E * 1e9;
    const G_Pa = state.G * 1e9;
    const L_m = state.L;
    const d_m = state.d / 1000;
    const r_m = d_m / 2;
    const A_m2 = Math.PI * Math.pow(r_m, 2);
    const J_m4 = (Math.PI / 2) * Math.pow(r_m, 4);
    const F_N = state.F * 1000;
    const Torque_Nm = state.T * 1000;

    // Tension / Compression
    const sigma_Pa = F_N / A_m2;
    const sigma_MPa = sigma_Pa / 1e6;
    
    const strain_axial = sigma_Pa / E_Pa;
    const delta_L = L_m * strain_axial; // m
    const delta_L_mm = delta_L * 1000;
    
    const strain_lateral = -state.nu * strain_axial;

    // Torsion
    const tau_max_Pa = (Torque_Nm * r_m) / J_m4;
    const tau_max_MPa = tau_max_Pa / 1e6;

    const theta_rad = (Torque_Nm * L_m) / (J_m4 * G_Pa);
    const theta_deg = theta_rad * (180 / Math.PI);

    // Update Text
    sigmaInfo.innerText = `Eksenel Gerilme (σ): ${sigma_MPa.toFixed(2)} MPa`;
    tauInfo.innerText = `Maks. Kayma Gerilmesi (τ): ${tau_max_MPa.toFixed(2)} MPa`;
    
    deltaLInfo.innerText = delta_L_mm.toFixed(2);
    lateralStrainInfo.innerText = (strain_lateral * 100).toFixed(4);
    thetaInfo.innerText = theta_deg.toFixed(2);

    // Limit Check!
    let warning = false;
    if (Math.abs(sigma_MPa) >= state.yieldStress) {
        warning = true;
    }
    const max_shear_yield = state.yieldStress / Math.sqrt(3); // Von Mises yield criterion for shear -> τ_yield ≈ σ_yield / √3
    if (Math.abs(tau_max_MPa) >= max_shear_yield) {
        warning = true;
    }

    if(warning) {
        warningBox.classList.remove('hidden');
        tensionMeshSolid.material.color.setHex(warningColor);
        torsionMeshSolid.material.color.setHex(warningColor);
    } else {
        warningBox.classList.add('hidden');
        tensionMeshSolid.material.color.setHex(normalColor);
        torsionMeshSolid.material.color.setHex(normalColor);
    }

    // Update 3D Visuals
    // Exaggerate scale effect strictly for UI
    const visual_scale_axial = 1 + (strain_axial * 100); 
    const visual_scale_lateral = 1 + (strain_lateral * 100);
    
    tensionGroup.scale.set(visual_scale_lateral, visual_scale_axial, visual_scale_lateral);
    
    // Torsion twist mapping on vertices
    updateTorsionGeometry(theta_rad * 30); // Multipler for visual effect
}

function updateTorsionGeometry(twistAngle) {
    const positions = torsionGeometry.attributes.position;
    
    for ( let i = 0; i < positions.count; i ++ ) {
        const y = baseTorsionPositions[i * 3 + 1];
        // Normalize y across the length (-baseL/2 to baseL/2)
        const normalizedY = (y + baseL / 2) / baseL; // 0 (bottom) to 1 (top)
        
        const angle = normalizedY * twistAngle;

        const x = baseTorsionPositions[i * 3];
        const z = baseTorsionPositions[i * 3 + 2];

        // Rotate around Y axis
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);

        positions.setXYZ(
            i,
            x * cosA - z * sinA, // new X
            y,                   // Y remains the same
            x * sinA + z * cosA  // new Z
        );
    }
    positions.needsUpdate = true;
    torsionGeometry.computeVertexNormals();
}

// THREE JS SETUP
const mainContainer = document.querySelector('.canvases');

function createScene(containerId) {
    const container = document.getElementById(containerId);
    const scene = new THREE.Scene();
    
    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);
    // Move up and back to see the cylinder better
    camera.position.set(0, 3, 20);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(10, 20, 10);
    scene.add(dirLight);

    return { scene, camera, renderer, container };
}

const tensionVP = createScene('canvas-tension');
const torsionVP = createScene('canvas-torsion');

const baseL = 8;
const baseR = 1.5;

// Materials
const matSolid = new THREE.MeshPhongMaterial({ 
    color: normalColor,
    shininess: 80,
    transparent: true,
    opacity: 0.8
});
const matWire = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    wireframe: true,
    transparent: true,
    opacity: 0.15
});

// Tension Objects
const tensionGeometry = new THREE.CylinderGeometry(baseR, baseR, baseL, 32, 8); // more height segments for cool wireframe
const tensionMeshSolid = new THREE.Mesh(tensionGeometry, matSolid.clone());
const tensionWire = new THREE.Mesh(tensionGeometry, matWire.clone());
const tensionGroup = new THREE.Group();
tensionGroup.add(tensionMeshSolid);
tensionGroup.add(tensionWire);
tensionVP.scene.add(tensionGroup);

// Torsion Objects
// Needs dense geometry around circumference and height for smooth twist
const torsionGeometry = new THREE.CylinderGeometry(baseR, baseR, baseL, 32, 32);
const baseTorsionPositions = new Float32Array(torsionGeometry.attributes.position.array); // save original geometry

const torsionMeshSolid = new THREE.Mesh(torsionGeometry, matSolid.clone());
const torsionWire = new THREE.Mesh(torsionGeometry, matWire.clone());
// Use a group or just add? Actually wait, we must add both meshes to act on the same altered geometry.
// But we actually only mutate torsionGeometry which is SHARED by both meshes! So this rocks!
const torsionGroup = new THREE.Group();
torsionGroup.add(torsionMeshSolid);
torsionGroup.add(torsionWire);
torsionVP.scene.add(torsionGroup);


// Create Grids so we can visually reference the deformation scale
const grid1 = new THREE.GridHelper(15, 15, 0xffffff, 0x444444);
grid1.position.y = -baseL/2;
tensionVP.scene.add(grid1);

const grid2 = new THREE.GridHelper(15, 15, 0xffffff, 0x444444);
grid2.position.y = -baseL/2;
torsionVP.scene.add(grid2);


// Animation Loop
let time = 0;
function animate() {
    requestAnimationFrame(animate);

    // Rotate camera smoothly around subject
    time += 0.003;
    const camX = Math.sin(time) * 20;
    const camZ = Math.cos(time) * 20;
    
    tensionVP.camera.position.set(camX, 2, camZ);
    tensionVP.camera.lookAt(0,0,0);
    
    torsionVP.camera.position.set(camX, 2, camZ);
    torsionVP.camera.lookAt(0,0,0);

    tensionVP.renderer.render(tensionVP.scene, tensionVP.camera);
    torsionVP.renderer.render(torsionVP.scene, torsionVP.camera);
}
animate();

// Resizing
window.addEventListener('resize', () => {
    [tensionVP, torsionVP].forEach(vp => {
        vp.camera.aspect = vp.container.clientWidth / vp.container.clientHeight;
        vp.camera.updateProjectionMatrix();
        vp.renderer.setSize(vp.container.clientWidth, vp.container.clientHeight);
    });
});

// Setup Listeners
[eSlider, poiSlider, lSlider, dSlider, fSlider, tSlider].forEach(slider => {
    slider.addEventListener('input', updateState);
});

scenarioBtn.addEventListener('click', () => {
    // To match user images Problem 1: G=83, and max torque limit shouldn't immediately yield,
    // Steel yield stress around 500 MPa for high carbon to prevent yield limit hit right away!
    matSelect.value = 'custom';
    state.yieldStress = 500;
    
    eSlider.value = 215.8; // resulting from backward math e = 2g(1+poisson) -> 2*83*(1.3)
    poiSlider.value = 0.3;
    lSlider.value = 6;
    dSlider.value = 113.98; // as calculated by the formula
    fSlider.value = 0;
    tSlider.value = 12; // 12 kN*m Torque
    updateState();
});

matSelect.addEventListener('change', (e) => {
    switch(e.target.value) {
        case 'steel':
            eSlider.value = 200;
            poiSlider.value = 0.3;
            state.yieldStress = 250;
            break;
        case 'aluminum':
            eSlider.value = 69;
            poiSlider.value = 0.33;
            state.yieldStress = 95;
            break;
        case 'custom':
            state.yieldStress = 500;
            break;
    }
    updateState();
});

// Initial run
calculateG();
updateState();
