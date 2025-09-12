// This file is being kept for mock data, but branchData is now sourced from Supabase.
// NOTE: `branchData` is deprecated and will be removed. Use database queries instead.
export const branchData: { [key: string]: any } = {
  principal: {
    id: 'principal',
    name: 'Sucursal Principal',
    ruc: '20415800369',
    razonSocial: 'Luis Lopez SAC',
    address: 'Av. El Sol 123, Piso 4',
    district: 'Cusco',
    province: 'Cusco',
    department: 'Cusco',
    phone: '(084) 223344',
    email: 'principal@luislopezsac.com',
  },
  secundaria: {
    id: 'secundaria',
    name: 'Sucursal Secundaria',
    ruc: '20415800369',
    razonSocial: 'Luis Lopez SAC',
    address: 'Calle Las Begonias 456',
    district: 'San Isidro',
    province: 'Lima',
    department: 'Lima',
    phone: '(01) 4455667',
    email: 'secundaria@luislopezsac.com',
  }
};

export const clients = [
  { id: '10', type: 'RUC', doc: '20678834778', name: 'Schamberger Inc' },
  { id: '9', type: 'RUC', doc: '20857778491', name: 'Goodwin Group' },
  { id: '8', type: 'RUC', doc: '10621413901', name: 'Lindgren-Huel' },
  { id: '7', type: 'DNI', doc: '10283198931', name: 'Rohan Group' },
  { id: '6', type: 'RUC', doc: '10236095114', name: 'Witting LLC' },
];

export const products = [
    { id: 'P001', code: '73467', description: 'Maiores atque earum maxime rem non aperiam.', category: 'Lacteos', price: 90.00 },
    { id: 'P002', code: '28175', description: 'Doloribus enim similique quia autem necessitatibus consectetur.', category: 'Bebidas', price: 60.00 },
    { id: 'P003', code: '42632', description: 'Debitis sit numquam voluptas omnis doloribus aut.', category: 'Limpieza', price: 60.00 },
    { id: 'P004', code: '93783', description: 'Voluptatibus ullam dolorem qui cum impedit voluptatem.', category: 'Abarrotes', price: 90.00 },
    { id: 'P005', code: '41747', description: 'Quis non saepe dolor a ut veniam.', category: 'Carnes', price: 80.00 },
];

export const mockInvoices = [
  {
    serie: 'F001',
    correlativo: '1',
    client: {
      tipoDoc: '6',
      doc: '20678834778',
      name: 'Schamberger Inc',
    },
    items: [
      { id: 'P001', code: '73467', description: 'Maiores atque earum maxime rem non aperiam.', quantity: 2, unitPrice: 90.00, total: 180.00 },
      { id: 'P002', code: '28175', description: 'Doloribus enim similique quia autem necessitatibus consectetur.', quantity: 1, unitPrice: 60.00, total: 60.00 },
      { id: 'P003', code: '42632', description: 'Debitis sit numquam voluptas omnis doloribus aut.', quantity: 3, unitPrice: 60.00, total: 180.00 },
    ],
  },
  {
    serie: 'F001',
    correlativo: '2',
    client: {
      tipoDoc: '6',
      doc: '20857778491',
      name: 'Goodwin Group',
    },
    items: [
      { id: 'P004', code: '93783', description: 'Voluptatibus ullam dolorem qui cum impedit voluptatem.', quantity: 1, unitPrice: 90.00, total: 90.00 },
      { id: 'P005', code: '41747', description: 'Quis non saepe dolor a ut veniam.', quantity: 1, unitPrice: 80.00, total: 80.00 },
    ],
  },
    {
    serie: 'F001',
    correlativo: '3',
    client: {
      tipoDoc: '6',
      doc: '10621413901',
      name: 'Lindgren-Huel',
    },
    items: [
      { id: 'P002', code: '28175', description: 'Doloribus enim similique quia autem necessitatibus consectetur.', quantity: 5, unitPrice: 60.00, total: 300.00 },
    ],
  },
  {
    serie: 'B001',
    correlativo: '1',
    client: {
      tipoDoc: '1',
      doc: '10283198931',
      name: 'Rohan Group',
    },
    items: [
      { id: 'P001', code: '73467', description: 'Maiores atque earum maxime rem non aperiam.', quantity: 1, unitPrice: 90.00, total: 90.00 },
      { id: 'P003', code: '42632', description: 'Debitis sit numquam voluptas omnis doloribus aut.', quantity: 1, unitPrice: 60.00, total: 60.00 },
    ],
  },
];
