import React from 'react';
import { Database, ShieldCheck, Cpu } from 'lucide-react';
export const Footer = () => {
    return (<footer className="border-t border-slate-800/80 bg-slate-950 py-8 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center space-x-2 text-slate-400 text-sm">
            <Database className="w-4 h-4 text-sky-400"/>
            <span className="font-semibold text-slate-300">CodeBench DBMS Project</span>
            <span>•</span>
            <span>MySQL 8.4 InnoDB Relational Architecture</span>
          </div>

          <div className="flex items-center space-x-6 text-xs text-slate-400">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400"/>
              Review 1 & 2 Tested
            </span>
            <span className="flex items-center gap-1">
              <Cpu className="w-3.5 h-3.5 text-sky-400"/>
              C++17 Remote Execution
            </span>
            <span>B.Tech CSE Database Laboratory</span>
          </div>
        </div>
      </div>
    </footer>);
};
