import React, { useState } from 'react';
import axios from 'axios';
import * as XLSX from '@e965/xlsx';

export default function App() {
  const [tenderFile, setTenderFile] = useState(null);
  const [vendorSpec, setVendorSpec] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!tenderFile || !vendorSpec) {
      alert("Please upload both the BEL Requirement document and the Vendor Specification document/image.");
      return;
    }

    const formData = new FormData();
    formData.append('specDoc', tenderFile);
    formData.append('complianceDocs', vendorSpec);

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await axios.post('http://localhost:5000/api/process', formData, {
        timeout: 600000,
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setResult(response.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '1000px', margin: '40px auto', fontFamily: 'Segoe UI, Tahoma, Geneva, Verdana, sans-serif', padding: '20px', color: '#111' }}>
      {/* Header styling featuring BEL corporate deep navy and cerulean blue */}
      <div style={{ background: '#0b2545', padding: '25px', borderRadius: '8px', color: '#fff', marginBottom: '25px', borderBottom: '4px solid #00AEEF' }}>
        <h2 style={{ margin: '0 0 8px 0', fontSize: '24px' }}>Bharat Electronics Limited (BEL)</h2>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '18px', fontWeight: '400', color: '#00AEEF' }}>BEL Compliance Matrix Generator</h3>
        <p style={{ margin: 0, color: '#adb5bd', fontSize: '14px' }}>Upload the master BEL Requirement document and the vendor specification (PDF or Image) to run automated compliance validation.</p>
      </div>
      
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px', background: '#f8f9fa', padding: '25px', border: '1px solid #dcdcdc', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
        <div>
          <label style={{ display: 'block', marginBottom: '8px', color: '#0b2545' }}><strong>1. BEL Requirement Document (PDF / Image):</strong></label>
          <input 
            type="file" 
            onChange={(e) => setTenderFile(e.target.files[0])} 
            accept=".pdf,.txt,.png,.jpg,.jpeg" 
            style={{ padding: '6px', background: '#fff', border: '1px solid #ccc', borderRadius: '4px', width: '100%' }} 
          />
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '8px', color: '#0b2545' }}><strong>2. Vendor Specification Document (PDF / Image):</strong></label>
          <input 
            type="file" 
            onChange={(e) => setVendorSpec(e.target.files[0])} 
            accept=".pdf,.txt,.png,.jpg,.jpeg" 
            style={{ padding: '6px', background: '#fff', border: '1px solid #ccc', borderRadius: '4px', width: '100%' }} 
          />
        </div>

        <button 
          type="submit" 
          disabled={loading} 
          style={{ padding: '12px 20px', background: loading ? '#6c757d' : '#00AEEF', color: '#fff', border: 'none', borderRadius: '4px', cursor: loading ? 'not-allowed' : 'pointer', fontWeight: 'bold', fontSize: '15px', transition: 'background 0.2s' }}
        >
          {loading ? 'Processing Document Chunks (Local Air-Gapped Pipeline)...' : 'Run Compliance Evaluation'}
        </button>
      </form>

      {loading && (
        <div style={{ marginTop: '20px', padding: '15px', background: '#e0f7fa', borderRadius: '4px', textAlign: 'center', border: '1px solid #b2ebf2' }}>
          <p style={{ margin: 0, fontStyle: 'italic', color: '#006064' }}>
            🧠 Local AI and Docling/Vision models are cross-referencing tender requirements against vendor assets. This may take a moment...
          </p>
        </div>
      )}

      {error && (
        <div style={{ marginTop: '20px', padding: '15px', background: '#f8d7da', color: '#721c24', borderRadius: '4px', border: '1px solid #f5c6cb' }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      {result && (
        <div style={{ marginTop: '30px', background: '#f8f9fa', padding: '25px', borderRadius: '8px', border: '1px solid #dcdcdc', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
            <h3 style={{ margin: 0, color: '#0b2545' }}>Evaluation Results</h3>
            <button 
              onClick={() => {
                const formattedData = [];
                result.matrix_data?.forEach((chunkData) => {
                  const matrix = chunkData.compliance_matrix || {};
                  Object.entries(matrix).forEach(([reqId, data]) => {
                    const isObj = typeof data === 'object' && data !== null;
                    formattedData.push({
                      "Req ID": reqId,
                      "Requirement Description": isObj ? data.requirement : data,
                      "Status": isObj ? data.status : 'UNKNOWN',
                      "Vendor Remarks": isObj ? data.remarks : 'N/A'
                    });
                  });
                });
                const worksheet = XLSX.utils.json_to_sheet(formattedData);
                const workbook = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(workbook, worksheet, "Compliance Matrix");
                XLSX.writeFile(workbook, "GeM_Compliance_Matrix.xlsx");
              }}
              style={{ padding: '10px 18px', background: '#138496', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
            >
              Download Excel (.xlsx)
            </button>
          </div>
          <p style={{ color: '#495057' }}><strong>Total Chunks Processed:</strong> {result.total_chunks_processed}</p>
          
          {result.matrix_data && result.matrix_data.map((chunkData, index) => {
            const matrix = chunkData.compliance_matrix || {};
            const isEmptyMatrix = Object.keys(matrix).length === 0;

            return (
              <div key={index} style={{ background: '#fff', padding: '15px', marginTop: '15px', border: '1px solid #dcdcdc', borderRadius: '6px' }}>
                <h4 style={{ margin: '0 0 10px 0', color: '#0b2545' }}>Chunk {index + 1} Analysis</h4>
                
                {isEmptyMatrix ? (
                  <p style={{ color: '#6c757d', fontStyle: 'italic', margin: 0 }}>
                    ℹ️ No compliance items found in this chunk.
                  </p>
                ) : (
                  <div style={{ maxHeight: '450px', overflowY: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                      <thead>
                        <tr style={{ background: '#0b2545', color: '#fff', textAlign: 'left' }}>
                          <th style={{ padding: '10px', border: '1px solid #0b2545', width: '10%' }}>Req ID</th>
                          <th style={{ padding: '10px', border: '1px solid #0b2545', width: '40%' }}>Requirement Description</th>
                          <th style={{ padding: '10px', border: '1px solid #0b2545', width: '15%' }}>Status</th>
                          <th style={{ padding: '10px', border: '1px solid #0b2545', width: '35%' }}>Vendor Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(matrix).map(([reqId, data], idx) => {
                          const isObj = typeof data === 'object' && data !== null;
                          const reqDesc = isObj ? data.requirement : data;
                          const status = isObj ? data.status : 'UNKNOWN';
                          const remarks = isObj ? data.remarks : 'N/A';

                          const isCompliant = status === 'COMPLIANT';

                          return (
                            <tr key={idx} style={{ background: idx % 2 === 0 ? '#ffffff' : '#fcfcfc' }}>
                              <td style={{ padding: '10px', border: '1px solid #dee2e6', fontWeight: 'bold', verticalAlign: 'top', color: '#0b2545' }}>{reqId}</td>
                              <td style={{ padding: '10px', border: '1px solid #dee2e6', verticalAlign: 'top' }}>{reqDesc}</td>
                              <td style={{ 
                                padding: '10px', 
                                border: '1px solid #dee2e6', 
                                fontWeight: 'bold', 
                                verticalAlign: 'top', 
                                color: isCompliant ? '#218838' : '#c82333' 
                              }}>
                                {status}
                              </td>
                              <td style={{ padding: '10px', border: '1px solid #dee2e6', verticalAlign: 'top' }}>{remarks}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}