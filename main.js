mapboxgl.accessToken = 'pk.eyJ1IjoidHR0dHl5eXl6enp6IiwiYSI6ImNtaGltZWQ2NzBldTQybHF3MzI5bGVmZ2IifQ.U13Yqh805RL1WSfBUIFy_A';

let map;
let sortedData = [];
let markers = [];
let movingMarker;
let animationId;
let routeSource;
let isPaused = true;
let currentIndex = 0; // 当前所在节点索引
let progressInterval; // 进度条定时器

// 读取数据
fetch('data.json')
  .then(res => res.json())
  .then(data => {
    sortedData = data.features.sort((a,b)=>a.properties.time_start - b.properties.time_start);
    initMap();
  })
  .catch(err => alert("数据加载失败，请检查 data.json！"));

function initMap(){
  map = new mapboxgl.Map({
    container:'map',
    style:'mapbox://styles/mapbox/dark-v11',
    center: sortedData[0].geometry.coordinates,
    zoom: 6
  });

  map.on('load', ()=>{
    // 添加地名标签数据源
    map.addSource('place-labels', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: sortedData.map((f, i) => ({
          type: 'Feature',
          geometry: f.geometry,
          properties: {
            name: f.properties.name,
            index: i
          }
        }))
      }
    });

    // 添加地名标签图层
    map.addLayer({
      id: 'place-labels-layer',
      type: 'symbol',
      source: 'place-labels',
      layout: {
        'text-field': ['get', 'name'],
        'text-offset': [0, 1.2], // 文字显示在点的下方
        'text-anchor': 'top',
        'text-allow-overlap': false,
        'text-ignore-placement': false
      },
      paint: {
        'text-color': '#f5d97e',
        'text-halo-color': 'rgba(0, 0, 0, 0.7)',
        'text-halo-width': 2
      }
    });

    // 初始化灰色轨迹
    const routeGeoJSON = {
      type:'Feature',
      geometry:{type:'LineString', coordinates:sortedData.map(f=>f.geometry.coordinates)}
    };
    map.addSource('route', {type:'geojson', data:routeGeoJSON});
    routeSource = map.getSource('route');

    map.addLayer({
      id:'route-line',
      type:'line',
      source:'route',
      paint:{
        'line-color':'#555',
        'line-width':4,
        'line-opacity':0.6
      }
    });

    // 创建节点 Marker
    sortedData.forEach((f,i)=>{
      const el = document.createElement('div');
      el.className = 'marker';
      // 初始时只有第一个节点高亮
      if(i === 0) el.classList.add('highlight');

      const marker = new mapboxgl.Marker(el)
        .setLngLat(f.geometry.coordinates)
        .addTo(map);

      markers.push(marker);
    });

    // 小人初始化
    const personEl = document.createElement('div');
    personEl.className='person-marker';
    movingMarker = new mapboxgl.Marker(personEl)
      .setLngLat(sortedData[0].geometry.coordinates)
      .addTo(map);

    // 控制按钮事件
    document.getElementById('play').onclick = ()=>{
      if (isPaused) {
        isPaused = false;
        animateTrack(currentIndex);
      }
    };
    document.getElementById('pause').onclick = ()=>{
      isPaused = true;
      cancelAnimationFrame(animationId);
      if (progressInterval) {
        clearInterval(progressInterval);
      }
    };

    // 初始显示第一个节点信息
    showNodeInfo(0);
  });
}

function animateTrack(index){
  if(index >= sortedData.length - 1 || isPaused) return;

  const start = sortedData[index].geometry.coordinates;
  const end = sortedData[index + 1].geometry.coordinates;
  let progress = 0;
  const speed = 0.004; // 可根据实际调整速度

  // 清除进度条
  hideInfoAndShowProgress();

  function move(){
    if(isPaused) return;

    progress += speed;
    if(progress > 1) progress = 1;

    const lng = start[0] + (end[0] - start[0]) * progress;
    const lat = start[1] + (end[1] - start[1]) * progress;
    movingMarker.setLngLat([lng, lat]);

    // 地图始终聚焦到小人
    map.setCenter([lng, lat]);

    // 更新轨迹高亮
    const routeCoords = sortedData.slice(0, index + 1).map(f => f.geometry.coordinates);
    routeCoords.push([lng, lat]);
    routeSource.setData({
      type: 'Feature',
      geometry: {type: 'LineString', coordinates: routeCoords}
    });

    if(progress < 1){
      animationId = requestAnimationFrame(move);
    } else {
      // 到达节点，更新当前索引
      currentIndex = index + 1;
      // 高亮所有已经过的节点
      highlightPassedNodes(currentIndex);
      // 显示节点信息并停留3秒
      showNodeInfo(currentIndex);
      startProgressTimer(3000); // 3秒倒计时
      
      // 3秒后继续下一节点
      setTimeout(() => {
        if (!isPaused) {
          animateTrack(currentIndex);
        }
      }, 3000);
    }
  }
  
  move();
}

// 高亮所有已经过的节点
function highlightPassedNodes(currentIdx) {
  markers.forEach((marker, idx) => {
    if (idx <= currentIdx) {
      marker.getElement().classList.add('highlight');
    }
  });
}

// 显示节点信息
function showNodeInfo(idx) {
  const infoContent = document.getElementById('info-content');
  const progressContainer = document.getElementById('progress-container');
  const f = sortedData[idx];
  
  // 更新信息内容
  infoContent.innerHTML = `
    <div class="sidebar-title">${f.properties.name}</div>
    <div class="sidebar-time">${f.properties.time_label}</div>
    <div class="sidebar-type">${f.properties.type}</div>
    <div class="sidebar-desc">${f.properties.description}</div>
  `;
  
  // 更新时间标签
  document.getElementById('time-label').innerText = `${f.properties.time_label} — ${f.properties.name}`;
  
  // 显示信息，隐藏进度条
  infoContent.classList.add('active');
  progressContainer.classList.remove('active');
}

// 隐藏信息并显示进度条
function hideInfoAndShowProgress() {
  const infoContent = document.getElementById('info-content');
  const progressContainer = document.getElementById('progress-container');
  const progressBar = document.getElementById('progress-bar');
  
  infoContent.classList.remove('active');
  infoContent.innerHTML = '';
  progressBar.style.width = '0%';
  progressContainer.classList.add('active');
}

// 启动进度条定时器
function startProgressTimer(duration) {
  if (progressInterval) {
    clearInterval(progressInterval);
  }
  
  const progressBar = document.getElementById('progress-bar');
  const start = Date.now();
  const end = start + duration;
  
  progressInterval = setInterval(() => {
    const now = Date.now();
    const percent = (now - start) / (end - start) * 100;
    progressBar.style.width = `${percent}%`;
    
    if (now >= end) {
      clearInterval(progressInterval);
    }
  }, 10);
}