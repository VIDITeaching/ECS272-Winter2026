import React, { useEffect, useState, useRef } from 'react';
import * as d3 from 'd3';
import { sankey as d3Sankey, sankeyLinkHorizontal } from 'd3-sankey';
import { isEmpty } from 'lodash';
import { useResizeObserver, useDebounceCallback } from 'usehooks-ts';
import { Select, MenuItem, FormControl, InputLabel, SelectChangeEvent } from '@mui/material';
import { ComponentSize } from '../types';

interface Athlete {
    code: string;
    discipline: string;
    birth_date: string;
}

interface Medallist {
    code_athlete: string;
    medal_type: string;
    discipline: string;
}

interface Node {
    name: string;
    category?: string;
    value?: number;
    avgAge?: number;
}

interface Link {
    source: number | Node;
    target: number | Node;
    value: number;
}

const gameDate = new Date("2024-07-26");

function calculateAge(birthDateStr: string): number {
    if (!birthDateStr) return 0;
    const birthDate = new Date(birthDateStr);
    if (isNaN(birthDate.getTime())) return 0;
    
    let age = gameDate.getFullYear() - birthDate.getFullYear();
    const m = gameDate.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && gameDate.getDate() < birthDate.getDate())) {
        age--;
    }
    return age;
}

export default function MedalSankey() {
    const [athletes, setAthletes] = useState<Athlete[]>([]);
    const [medallists, setMedallists] = useState<Medallist[]>([]);
    const [disciplines, setDisciplines] = useState<string[]>([]);
    const [selectedDiscipline, setSelectedDiscipline] = useState<string>('All');
    
    const svgRef = useRef<SVGSVGElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState<ComponentSize>({ width: 0, height: 0 });
    const onResize = useDebounceCallback((size: ComponentSize) => setSize(size), 200);

    useResizeObserver({ ref: containerRef as React.RefObject<HTMLDivElement>, onResize });

    useEffect(() => {
        const loadData = async () => {
            try {
                const athletesData = await d3.csv('../../data/athletes.csv');
                const medallistsData = await d3.csv('../../data/medallists.csv');

                const processedAthletes = athletesData.map(d => ({
                    code: d.code || '',
                    discipline: (d.disciplines || '').replace(/[\[\]']/g, "").split(',')[0].trim(),
                    birth_date: d.birth_date || ''
                })).filter(d => d.code);

                const processedMedallists = medallistsData.map(d => ({
                    code_athlete: d.code_athlete || '',
                    medal_type: d.medal_type || '',
                    discipline: d.discipline || ''
                })).filter(d => d.code_athlete);

                const uniqueDisciplines = Array.from(new Set(processedAthletes.map(d => d.discipline))).sort();
                
                setAthletes(processedAthletes);
                setMedallists(processedMedallists);
                setDisciplines(['All', ...uniqueDisciplines]);

            } catch (error) {
                console.error("Error loading CSV", error);
            }
        };
        loadData();
    }, []);

    useEffect(() => {
        if (isEmpty(athletes) || isEmpty(medallists) || size.width === 0 || size.height === 0) return;
        
        // We do NOT clear the SVG here anymore to allow transitions
        // d3.select(svgRef.current).selectAll('*').remove();
        
        renderSankey();

    }, [athletes, medallists, selectedDiscipline, size]);

    const renderSankey = () => {
        if (!svgRef.current) return;
        const svg = d3.select(svgRef.current);

        const filteredAthletes = selectedDiscipline === 'All' 
            ? athletes 
            : athletes.filter(d => d.discipline === selectedDiscipline);

        const filteredMedallists = selectedDiscipline === 'All'
            ? medallists
            : medallists.filter(d => d.discipline === selectedDiscipline);

        const athleteMedalMap = new Map<string, string>();
        
        filteredMedallists.forEach(m => {
            const current = athleteMedalMap.get(m.code_athlete);
            if (!current) {
                athleteMedalMap.set(m.code_athlete, m.medal_type);
            } else {
                // A single athlete might have multiple medals. We prioritize Gold > Silver > Bronze.
                if (m.medal_type === 'Gold Medal') athleteMedalMap.set(m.code_athlete, 'Gold Medal');
                else if (m.medal_type === 'Silver Medal' && current !== 'Gold Medal') athleteMedalMap.set(m.code_athlete, 'Silver Medal');
                else if (m.medal_type === 'Bronze Medal' && current !== 'Gold Medal' && current !== 'Silver Medal') athleteMedalMap.set(m.code_athlete, 'Bronze Medal');
            }
        });

        let groups = {
            'All Athletes': { count: 0, totalAge: 0 },
            'Gold Medal': { count: 0, totalAge: 0 },
            'Silver Medal': { count: 0, totalAge: 0 },
            'Bronze Medal': { count: 0, totalAge: 0 },
            'No Medal': { count: 0, totalAge: 0 }
        };

        filteredAthletes.forEach(a => {
            const age = calculateAge(a.birth_date);
            if (age <= 0) return; 

            groups['All Athletes'].count++;
            groups['All Athletes'].totalAge += age;

            const medal = athleteMedalMap.get(a.code) || 'No Medal';
            groups[medal as keyof typeof groups].count++;
            groups[medal as keyof typeof groups].totalAge += age;
        });

        // Prepare target nodes with calculated stats
        const targetNodesRaw = [
            { name: "Gold Medal", category: "gold" },
            { name: "Silver Medal", category: "silver" },
            { name: "Bronze Medal", category: "bronze" },
            { name: "No Medal", category: "none" }
        ].map(n => ({
            ...n,
            value: groups[n.name as keyof typeof groups].count,
            avgAge: groups[n.name as keyof typeof groups].count > 0 
                ? groups[n.name as keyof typeof groups].totalAge / groups[n.name as keyof typeof groups].count 
                : 0
        }));

        // Sort target nodes by avgAge descending
        targetNodesRaw.sort((a, b) => (b.avgAge || 0) - (a.avgAge || 0));

        // Create full nodes array
        const nodes = [
            { 
                name: "All Athletes", 
                category: "all",
                value: groups['All Athletes'].count,
                avgAge: groups['All Athletes'].count > 0 
                    ? groups['All Athletes'].totalAge / groups['All Athletes'].count 
                    : 0
            },
            ...targetNodesRaw
        ];

        // Create links (Source is always index 0)
        const links = targetNodesRaw.map((targetNode, index) => ({
            source: 0,
            target: index + 1, // +1 because index 0 is "All Athletes"
            value: targetNode.value || 0
        }));

        const { width, height } = size;
        const margin = { top: 40, right: 20, bottom: 20, left: 20 };

        const sankeyGenerator = d3Sankey<Node, Link>()
            .nodeWidth(20)
            .nodePadding(20)
            .extent([[margin.left, margin.top], [width - margin.right, height - margin.bottom]])
            .nodeSort((a, b) => {
                // Sort by avgAge descending
                return (b.avgAge || 0) - (a.avgAge || 0);
            });

        const { nodes: graphNodes, links: graphLinks } = sankeyGenerator({
            nodes: nodes.map(d => ({ ...d })),
            links: links.map(d => ({ ...d }))
        });

        // Color scale
        const colorScale = d3.scaleOrdinal()
            .domain(["all", "gold", "silver", "bronze", "none"])
            .range(["#1f77b4", "#FFD700", "#C0C0C0", "#CD7F32", "#808080"]);

        // --- RENDER & TRANSITION ---

        // 1. Setup Groups
        let linkGroup = svg.select<SVGGElement>(".links");
        if (linkGroup.empty()) {
            linkGroup = svg.append("g").attr("class", "links").attr("fill", "none").attr("stroke-opacity", 0.5);
        }
        
        let nodeGroup = svg.select<SVGGElement>(".nodes");
        if (nodeGroup.empty()) {
            nodeGroup = svg.append("g").attr("class", "nodes");
        }

        // 2. Title
        let title = svg.select<SVGTextElement>(".chart-title");
        if (title.empty()) {
            title = svg.append("text")
                .attr("class", "chart-title")
                .attr("x", width / 2)
                .attr("y", margin.top / 2)
                .attr("text-anchor", "middle")
                .style("font-weight", "bold")
                .style("font-size", "16px");
        }
        title.text(`Medal Distribution Flow (${selectedDiscipline})`);

        // 3. Links
        const link = linkGroup.selectAll<SVGPathElement, Link>("path")
            .data(graphLinks, (d: any) => `${d.source.name}-${d.target.name}`);

        link.exit()
            .transition().duration(500)
            .style("opacity", 0)
            .remove();

        const linkEnter = link.enter()
            .append("path")
            .attr("d", sankeyLinkHorizontal())
            .attr("stroke-width", d => Math.max(1, d.width || 0))
            .style("opacity", 0)
            .style("mix-blend-mode", "multiply");

        linkEnter.append("title");

        const linkMerge = linkEnter.merge(link);
        
        linkMerge.select("title")
            .text(d => {
                const source = d.source as unknown as Node;
                const target = d.target as unknown as Node;
                return `${source.name} → ${target.name}\n${d.value} Athletes`;
            });

        linkMerge.transition().duration(750)
            .attr("d", sankeyLinkHorizontal())
            .attr("stroke", d => {
                const targetNode = d.target as unknown as Node;
                return colorScale(targetNode.category || 'none') as string;
            })
            .attr("stroke-width", d => Math.max(1, d.width || 0))
            .style("opacity", 1);

        // 4. Nodes
        const node = nodeGroup.selectAll<SVGGElement, Node>("g")
            .data(graphNodes, (d: any) => d.name);

        node.exit()
            .transition().duration(500)
            .style("opacity", 0)
            .remove();

        const nodeEnter = node.enter()
            .append("g")
            .attr("transform", d => `translate(${d.x0},${d.y0})`)
            .style("opacity", 0);

        nodeEnter.append("rect")
            .attr("stroke", "#000");
        
        nodeEnter.append("title");

        nodeEnter.append("text")
            .attr("class", "node-label")
            .style("font-weight", "bold")
            .style("font-size", "12px");

        nodeEnter.append("text")
            .attr("class", "node-sublabel")
            .style("font-size", "10px")
            .style("fill", "#555");

        const nodeMerge = nodeEnter.merge(node);

        nodeMerge.transition().duration(750)
            .attr("transform", d => `translate(${d.x0},${d.y0})`)
            .style("opacity", 1);

        // Update Rects
        nodeMerge.select("rect")
            .transition().duration(750)
            .attr("height", d => Math.max(0, (d.y1 || 0) - (d.y0 || 0)))
            .attr("width", d => Math.max(0, (d.x1 || 0) - (d.x0 || 0)))
            .attr("fill", d => colorScale(d.category || 'none') as string);

        nodeMerge.select("rect").select("title")
             .text(d => `${d.name}\n${d.value} Athletes\nAvg Age: ${d.avgAge?.toFixed(1)}`);

        // Update Labels
        nodeMerge.select(".node-label")
            .text((d: any) => d.name)
            .transition().duration(750)
            .attr("x", (d: any) => (d.x0 || 0) < width / 2 ? (d.x1 || 0) - (d.x0 || 0) + 6 : -6)
            .attr("y", (d: any) => ((d.y1 || 0) - (d.y0 || 0)) / 2)
            .attr("dy", "0.35em")
            .attr("text-anchor", (d: any) => (d.x0 || 0) < width / 2 ? "start" : "end");

        // Update Sub-Labels
        nodeMerge.select(".node-sublabel")
            .text((d: any) => `${d.value} (${d.avgAge?.toFixed(1)} yr)`)
            .transition().duration(750)
            .attr("x", (d: any) => (d.x0 || 0) < width / 2 ? (d.x1 || 0) - (d.x0 || 0) + 6 : -6)
            .attr("y", (d: any) => ((d.y1 || 0) - (d.y0 || 0)) / 2 + 14)
            .attr("dy", "0.35em")
            .attr("text-anchor", (d: any) => (d.x0 || 0) < width / 2 ? "start" : "end");
    };

    return (
        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '10px', display: 'flex', justifyContent: 'flex-end' }}>
                <FormControl size="small" style={{ minWidth: 150 }}>
                    <InputLabel id="discipline-select-label">Discipline</InputLabel>
                    <Select
                        labelId="discipline-select-label"
                        id="discipline-select"
                        value={selectedDiscipline}
                        label="Discipline"
                        onChange={(e: SelectChangeEvent) => setSelectedDiscipline(e.target.value)}
                    >
                        {disciplines.map((d) => (
                            <MenuItem key={d} value={d}>
                                {d}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
            </div>
            <div ref={containerRef} style={{ flex: 1, minHeight: 0 }}>
                <svg ref={svgRef} width="100%" height="100%"></svg>
            </div>
        </div>
    );
}
