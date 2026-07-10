// Engineering & Energy School BSc programmes, mapped to their owning department.
// Source: https://uenr.edu.gh/academic-departments-and-programmes/
export interface ProgrammeOption {
    programme: string;
    department: string;
}

export const PROGRAMMES: ProgrammeOption[] = [
    { programme: 'BSc Mechanical Engineering', department: 'Mechanical & Manufacturing Engineering' },
    { programme: 'BSc Electrical & Electronic Engineering', department: 'Electrical & Computer Engineering' },
    { programme: 'BSc Computer Engineering', department: 'Electrical & Computer Engineering' },
    { programme: 'BSc Civil Engineering', department: 'Civil & Environmental Engineering' },
    { programme: 'BSc Environmental Engineering', department: 'Civil & Environmental Engineering' },
    { programme: 'BSc Agricultural Engineering', department: 'Agricultural Engineering' },
    { programme: 'BSc Renewable Energy Engineering', department: 'Renewable Energy Engineering' },
    { programme: 'BSc Petroleum Engineering', department: 'Petroleum and Natural Gas Engineering' },
];

export const departmentForProgramme = (programme: string): string =>
    PROGRAMMES.find(p => p.programme === programme)?.department ?? '';
