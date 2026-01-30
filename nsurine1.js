document.addEventListener("DOMContentLoaded", () => {

    let enteredText = "";

    const tooltip = d3.select("body")
        .append("div")
        .attr("class", "tooltip")
        .style("position", "absolute")
        .style("background", "#fff")
        .style("border", "1px solid #000")
        .style("padding", "6px")
        .style("border-radius", "6px")
        .style("pointer-events", "none")
        .style("opacity", 0);

    const vowels = new Set("aeiouy");
    const consonants = new Set("bcdfghjklmnpqrstvwxz");
    const punctuation = new Set(".,!?:;");

    const colorScale = d3.scaleOrdinal()
        .domain(["Vowels", "Consonants", "Punctuation"])
        .range(d3.schemeSet2.slice(0, 3));

    function countCharacters(text) {
        const result = { vowels: {}, consonants: {}, punctuation: {} };
        const lowerText = text.toLowerCase();

        for (let char of lowerText) {
            if (vowels.has(char)) result.vowels[char] = (result.vowels[char] || 0) + 1;
            else if (consonants.has(char)) result.consonants[char] = (result.consonants[char] || 0) + 1;
            else if (punctuation.has(char)) result.punctuation[char] = (result.punctuation[char] || 0) + 1;
        }
        return result;
    }

    function renderTextSpans(text) {
        const container = d3.select("#wordbox");
        container.html("");
        text.split("").forEach(c => {
            container.append("span")
                .attr("class", "char-span")
                .attr("data-char", c.toLowerCase())
                .text(c);
        });
    }

    function prepareTreemapData(counts) {
        const makeGroup = (obj, groupName) => ({
            name: groupName,
            children: Object.entries(obj).map(([char, val]) => ({ name: char, value: val }))
        });

        return {
            name: "root",
            children: [
                makeGroup(counts.vowels, "Vowels"),
                makeGroup(counts.consonants, "Consonants"),
                makeGroup(counts.punctuation, "Punctuation")
            ]
        };
    }

    function drawTreemap(data) {
        const svg = d3.select("#treemap_svg");
        const width = +svg.attr("width");
        const height = +svg.attr("height");

        svg.selectAll("*").remove();

        const margin = { top: 8, right: 8, bottom: 8, left: 8 };
        const innerWidth = Math.max(10, width - margin.left - margin.right);
        const innerHeight = Math.max(10, height - margin.top - margin.bottom);

        const root = d3.hierarchy(data).sum(d => d.value).sort((a, b) => b.value - a.value);
        d3.treemap().size([innerWidth, innerHeight]).paddingInner(4).paddingOuter(6)(root);

        const nodes = svg.append("g")
            .attr("transform", `translate(${margin.left},${margin.top})`)
            .selectAll("g")
            .data(root.leaves())
            .enter()
            .append("g")
            .attr("transform", d => `translate(${d.x0},${d.y0})`);

        nodes.append("rect")
            .attr("width", d => Math.max(1, d.x1 - d.x0))
            .attr("height", d => Math.max(1, d.y1 - d.y0))
            .attr("fill", d => colorScale(d.parent.data.name))
            .attr("stroke", "black")
            .attr("stroke-width", 1)
            .on("mouseover", (event, d) => {
                tooltip.style("opacity", 1)
                    .html(`Character: <strong>${d.data.name}</strong><br>Count: ${d.data.value}`)
                    .style("left", `${event.pageX + 10}px`)
                    .style("top", `${event.pageY + 10}px`);
                highlightChar(d.data.name);
            })
            .on("mousemove", event => {
                tooltip.style("left", `${event.pageX + 10}px`).style("top", `${event.pageY + 10}px`);
            })
            .on("mouseout", () => {
                tooltip.style("opacity", 0);
                clearHighlight();
            })
            .on("click", (event, d) => {
                generateSankeyData(d.data.name);
            });

        nodes.append("text")
            .attr("x", 4)
            .attr("y", 14)
            .text(d => d.data.name)
            .attr("font-size", "12px")
            .attr("fill", "#000")
            .style("pointer-events", "none");
    }

    function highlightChar(char) {
        if (!char) return;

        d3.selectAll("#treemap_svg rect")
            .attr("stroke", d => (d.data.name === char ? "red" : "black"))
            .attr("stroke-width", d => (d.data.name === char ? 3 : 1));

        d3.selectAll("#sankey_svg rect")
            .attr("stroke", d => (d.name === char ? "red" : "black"))
            .attr("stroke-width", d => (d.name === char ? 3 : 1));

        d3.selectAll("#wordbox .char-span")
            .style("background-color", function () {
                return d3.select(this).attr("data-char") === char ? "yellow" : "transparent";
            });
    }

    function clearHighlight() {
        d3.selectAll("#treemap_svg rect, #sankey_svg rect").attr("stroke", "black").attr("stroke-width", 1);
        d3.selectAll("#wordbox .char-span").style("background-color", "transparent");
        tooltip.style("opacity", 0);
    }

    function generateSankeyData(selectedChar) {
        if (!enteredText) return;

        const text = enteredText;
        const before = {};
        const after = {};
        let count = 0;

        for (let i = 0; i < text.length; i++) {
            if (text[i] === selectedChar) {
                count++;
                if (i > 0 && /[a-z.,!?:;]/.test(text[i - 1])) {
                    before[text[i - 1]] = (before[text[i - 1]] || 0) + 1;
                }
                if (i < text.length - 1 && /[a-z.,!?:;]/.test(text[i + 1])) {
                    after[text[i + 1]] = (after[text[i + 1]] || 0) + 1;
                }
            }
        }

        drawSankey(selectedChar, before, after, count);
    }

    function charCategory(c) {
        if (vowels.has(c)) return "Vowels";
        if (consonants.has(c)) return "Consonants";
        if (punctuation.has(c)) return "Punctuation";
        return "Other";
    }

    function drawSankey(selectedChar, before, after, total) {
        const svg = d3.select("#sankey_svg");
        const width = +svg.attr("width");
        const height = +svg.attr("height");
        svg.selectAll("*").remove();

        d3.select("#flow_label").text(`Character flow for '${selectedChar}'`);

        const margin = { top: 12, left: 12, right: 12, bottom: 12 };
        const innerW = Math.max(10, width - margin.left - margin.right);
        const innerH = Math.max(10, height - margin.top - margin.bottom);

        const nodes = [{ name: selectedChar }];
        const nodeIndex = { [selectedChar]: 0 };
        let idx = 1;
        const links = [];

        for (let [c, val] of Object.entries(before)) {
            nodeIndex[c] = idx++;
            nodes.push({ name: c });
            links.push({ source: nodeIndex[c], target: 0, value: val });
        }
        for (let [c, val] of Object.entries(after)) {
            nodeIndex[c] = idx++;
            nodes.push({ name: c });
            links.push({ source: 0, target: nodeIndex[c], value: val });
        }

        const graph = {
            nodes: nodes.map(n => Object.assign({}, n)),
            links: links.map(l => Object.assign({}, l))
        };

        const sankeyGen = d3.sankey()
            .nodeWidth(20)
            .nodePadding(10)
            .extent([[0, 0], [innerW, innerH]])
            .nodeAlign(d3.sankeyCenter);

        sankeyGen(graph);

        svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`)
            .selectAll("path")
            .data(graph.links)
            .enter()
            .append("path")
            .attr("d", d3.sankeyLinkHorizontal())
            .attr("fill", "none")
            .attr("stroke", "#888")
            .attr("stroke-width", d => Math.max(1, d.width))
            .attr("opacity", 0.5);

        const nodeG = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`)
            .selectAll("g")
            .data(graph.nodes)
            .enter()
            .append("g")
            .attr("transform", d => `translate(${d.x0},${d.y0})`);

        nodeG.append("rect")
            .attr("width", d => Math.max(1, d.x1 - d.x0))
            .attr("height", d => Math.max(1, d.y1 - d.y0))
            .attr("rx", 6)
            .attr("ry", 6)
            .attr("fill", d => colorScale(charCategory(d.name)))
            .attr("stroke", "black")
            .attr("stroke-width", 1)
            .on("mouseover", (event, d) => {
                let html;
                if (d.name === selectedChar) html = `Character '${selectedChar}' appears ${total} times`;
                else {
                    const inLink = graph.links.find(l => l.source.index === nodeIndex[d.name] && l.target.index === 0);
                    const outLink = graph.links.find(l => l.source.index === 0 && l.target.index === nodeIndex[d.name]);
                    html = inLink ? `Character '${d.name}' flows into <br>character '${selectedChar}' ${inLink.value} times`
                        : outLink ? `Character '${selectedChar}' flows into <br>character '${d.name}' ${outLink.value} times`
                        : d.name;
                }
                tooltip.style("opacity", 1).html(html);
                highlightChar(d.name);
            })
            .on("mousemove", event => {
                tooltip.style("left", `${event.pageX + 10}px`).style("top", `${event.pageY + 10}px`);
            })
            .on("mouseout", () => clearHighlight());

        nodeG.append("text")
            .attr("x", d => (d.x1 - d.x0) + 6)
            .attr("y", d => (d.y1 - d.y0) / 2)
            .attr("dy", "0.35em")
            .text(d => d.name)
            .attr("font-size", "12px")
            .attr("fill", "#000");
    }

    d3.select("button").on("click", () => {
        let text = document.querySelector("#input_text")?.value || d3.select("#wordbox").text();
        enteredText = text.toLowerCase();

        d3.select("#sankey_svg").selectAll("*").remove();
        d3.select("#flow_label").text("Character flow for ....");

        if (!text.trim()) {
            d3.select("#treemap_svg").selectAll("*").remove();
            renderTextSpans("");
            return;
        }

        renderTextSpans(text);

        const counts = countCharacters(text);
        drawTreemap(prepareTreemapData(counts));
    });

});
