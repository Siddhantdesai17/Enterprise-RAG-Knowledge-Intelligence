
import { useCallback, useEffect, useRef, useState } from 'react'
import {
    AlertCircle,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Eye,
    File,
    FileText,
    FileUp,
    Filter,
    Loader2,
    Play,
    RefreshCw,
    Search,
    UploadCloud,
    X,
} from 'lucide-react'

import {
    getDocuments,
    getDocumentDetails,
    uploadDocument,
    processDocument,
} from '../services/api'

const PAGE_SIZE = 10

// ------------------------------------------------------
// Helpers
// ------------------------------------------------------

function getErrorMessage(error) {
    return (
        error?.response?.data?.detail ||
        error?.response?.data?.message ||
        error?.message ||
        'Something went wrong. Please try again.'
    )
}

function formatFileSize(bytes = 0) {
    if (!bytes) return '0 Bytes'

    const units = ['Bytes', 'KB', 'MB', 'GB']
    const index = Math.floor(Math.log(bytes) / Math.log(1024))

    return `${(bytes / Math.pow(1024, index)).toFixed(2)} ${units[index]}`
}

function formatDate(date) {
    if (!date) return '—'

    const parsedDate = new Date(date)

    if (Number.isNaN(parsedDate.getTime())) return '—'

    return parsedDate.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    })
}

function StatusBadge({ status }) {
    const normalizedStatus = status?.toLowerCase()

    const styles = {
        uploaded: 'bg-blue-400/10 text-blue-300 border-blue-400/20',
        processing: 'bg-amber-400/10 text-amber-300 border-amber-400/20',
        processed: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/20',
        failed: 'bg-red-400/10 text-red-300 border-red-400/20',
    }

    return (
        <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                styles[normalizedStatus] ||
                'bg-slate-400/10 text-slate-300 border-white/10'
            }`}
        >
            {status || 'Unknown'}
        </span>
    )
}

function StatCard({ title, value, description, icon: Icon, accent }) {
    const accentStyles = {
        cyan: 'bg-cyan-400/10 text-cyan-300 border-cyan-400/20',
        violet: 'bg-violet-400/10 text-violet-300 border-violet-400/20',
        emerald: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/20',
        amber: 'bg-amber-400/10 text-amber-300 border-amber-400/20',
    }

    return (
        <div className="rounded-2xl border border-white/[0.07] bg-[#111c32] p-5 transition hover:border-cyan-400/20">
            <div className="flex items-start justify-between">
                <div>
                    <p className="text-sm font-medium text-slate-400">
                        {title}
                    </p>

                    <h3 className="mt-3 text-3xl font-bold tracking-tight text-white">
                        {value}
                    </h3>

                    <p className="mt-2 text-xs text-slate-500">
                        {description}
                    </p>
                </div>

                <div
                    className={`rounded-xl border p-3 ${
                        accentStyles[accent] || accentStyles.cyan
                    }`}
                >
                    <Icon size={21} />
                </div>
            </div>
        </div>
    )
}

// ------------------------------------------------------
// Main Documents Page
// ------------------------------------------------------

export default function Documents() {
    const fileInputRef = useRef(null)

    // Document list
    const [documents, setDocuments] = useState([])
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)

    // Search and filters
    const [searchInput, setSearchInput] = useState('')
    const [searchQuery, setSearchQuery] = useState('')
    const [statusFilter, setStatusFilter] = useState('')
    const [departmentFilter, setDepartmentFilter] = useState('')
    const [fileTypeFilter, setFileTypeFilter] = useState('')

    // Loading and errors
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    // Document details
    const [selectedDocument, setSelectedDocument] = useState(null)
    const [detailLoading, setDetailLoading] = useState(false)

    // Processing
    const [processingId, setProcessingId] = useState(null)

    // Upload
    const [selectedFile, setSelectedFile] = useState(null)
    const [dragActive, setDragActive] = useState(false)
    const [uploadDepartment, setUploadDepartment] = useState('')
    const [uploadAccessLevel, setUploadAccessLevel] = useState('employee')
    const [uploadBy, setUploadBy] = useState('')
    const [uploading, setUploading] = useState(false)
    const [uploadProgress, setUploadProgress] = useState(0)
    const [uploadMessage, setUploadMessage] = useState('')
    const [uploadError, setUploadError] = useState('')

    // --------------------------------------------------
    // Fetch documents
    // --------------------------------------------------

    const fetchDocuments = useCallback(async () => {
        try {
            setLoading(true)
            setError('')

            const params = {
                skip: (page - 1) * PAGE_SIZE,
                limit: PAGE_SIZE,
            }

            if (searchQuery.trim()) {
                params.q = searchQuery.trim()
            }

            if (statusFilter) {
                params.status = statusFilter
            }

            if (departmentFilter) {
                params.department = departmentFilter
            }

            if (fileTypeFilter) {
                params.file_type = fileTypeFilter
            }

            const response = await getDocuments(params)
            const data = response?.data ?? response

            setDocuments(data?.items || [])
            setTotal(data?.total || 0)
        } catch (err) {
            setError(getErrorMessage(err))
            setDocuments([])
            setTotal(0)
        } finally {
            setLoading(false)
        }
    }, [
        page,
        searchQuery,
        statusFilter,
        departmentFilter,
        fileTypeFilter,
    ])

    useEffect(() => {
        fetchDocuments()
    }, [fetchDocuments])

    // --------------------------------------------------
    // Search and filters
    // --------------------------------------------------

    const handleSearch = (event) => {
        event.preventDefault()
        setPage(1)
        setSearchQuery(searchInput)
    }

    const handleFilterChange = (setter) => (event) => {
        setter(event.target.value)
        setPage(1)
    }

    const clearFilters = () => {
        setSearchInput('')
        setSearchQuery('')
        setStatusFilter('')
        setDepartmentFilter('')
        setFileTypeFilter('')
        setPage(1)
    }

    // --------------------------------------------------
    // Document details
    // --------------------------------------------------

    const handleViewDetails = async (documentId) => {
        try {
            setSelectedDocument(null)
            setDetailLoading(true)

            const response = await getDocumentDetails(documentId)
            const data = response?.data ?? response

            setSelectedDocument(data)
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setDetailLoading(false)
        }
    }

    const closeDetails = () => {
        setSelectedDocument(null)
    }

    // --------------------------------------------------
    // Process document
    // --------------------------------------------------

    const handleProcessDocument = async (documentId) => {
        try {
            setProcessingId(documentId)
            setError('')

            await processDocument(documentId)

            await fetchDocuments()

            if (selectedDocument?.document_id === documentId) {
                const response = await getDocumentDetails(documentId)
                setSelectedDocument(response?.data ?? response)
            }
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setProcessingId(null)
        }
    }

    // --------------------------------------------------
    // File selection
    // --------------------------------------------------

    const handleFileSelection = (file) => {
        if (!file) return

        setUploadMessage('')
        setUploadError('')
        setUploadProgress(0)

        const allowedExtensions = ['pdf', 'docx', 'txt', 'xlsx', 'pptx']
        const extension = file.name.split('.').pop()?.toLowerCase()

        if (!allowedExtensions.includes(extension)) {
            setSelectedFile(null)
            setUploadError(
                'Unsupported file type. Please select a PDF, DOCX, TXT, XLSX, or PPTX file.'
            )
            return
        }

        setSelectedFile(file)
    }

    const handleFileInputChange = (event) => {
        handleFileSelection(event.target.files?.[0])
    }

    const handleDragOver = (event) => {
        event.preventDefault()
        setDragActive(true)
    }

    const handleDragLeave = (event) => {
        event.preventDefault()
        setDragActive(false)
    }

    const handleDrop = (event) => {
        event.preventDefault()
        setDragActive(false)

        const file = event.dataTransfer.files?.[0]
        handleFileSelection(file)
    }

    const clearSelectedFile = () => {
        setSelectedFile(null)
        setUploadProgress(0)

        if (fileInputRef.current) {
            fileInputRef.current.value = ''
        }
    }

    // --------------------------------------------------
    // Upload document
    // --------------------------------------------------

    const handleUpload = async () => {
        if (!selectedFile) {
            setUploadError('Please select a document first.')
            return
        }

        try {
            setUploading(true)
            setUploadError('')
            setUploadMessage('')
            setUploadProgress(0)

            await uploadDocument({
                file: selectedFile,
                department: uploadDepartment,
                accessLevel: uploadAccessLevel,
                uploadedBy: uploadBy,
                onUploadProgress: (event) => {
                    if (event.total) {
                        const progress = Math.round(
                            (event.loaded * 100) / event.total
                        )

                        setUploadProgress(progress)
                    }
                },
            })

            setUploadMessage('Document uploaded successfully.')
            setSelectedFile(null)
            setUploadDepartment('')
            setUploadAccessLevel('employee')
            setUploadBy('')
            setUploadProgress(100)

            if (fileInputRef.current) {
                fileInputRef.current.value = ''
            }

            setPage(1)
            setSearchInput('')
            setSearchQuery('')
            setStatusFilter('')
            setDepartmentFilter('')
            setFileTypeFilter('')

            // Refresh the inventory after successful upload.
            // The page state change triggers a fetch if needed.
            await fetchDocuments()
        } catch (err) {
            setUploadError(getErrorMessage(err))
        } finally {
            setUploading(false)
        }
    }

    // --------------------------------------------------
    // Pagination and statistics
    // --------------------------------------------------

    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

    const processedCount = documents.filter(
        (doc) => doc.status?.toLowerCase() === 'processed'
    ).length

    const uploadedCount = documents.filter(
        (doc) => doc.status?.toLowerCase() === 'uploaded'
    ).length

    const failedCount = documents.filter(
        (doc) => doc.status?.toLowerCase() === 'failed'
    ).length

    const inputClass =
        'w-full rounded-xl border border-white/[0.08] bg-[#0b1528] px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 transition focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/10'

    const labelClass = 'mb-2 block text-xs font-medium text-slate-400'

    // --------------------------------------------------
    // Render
    // --------------------------------------------------

    return (
        <div className="min-h-full space-y-6 bg-[#080f1e] p-1 text-white">

            {/* ------------------------------------------ */}
            {/* Page Header */}
            {/* ------------------------------------------ */}

            <div className="relative overflow-hidden rounded-3xl border border-white/[0.07] bg-gradient-to-r from-[#102b4b] via-[#14234a] to-[#251c50] p-6 md:p-8">
                <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-cyan-400/10 blur-3xl" />

                <div className="relative flex flex-col justify-between gap-5 md:flex-row md:items-center">
                    <div>
                        <div className="mb-3 flex items-center gap-2">
                            <div className="rounded-lg bg-cyan-400/10 p-2 text-cyan-300">
                                <FileText size={20} />
                            </div>

                            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
                                Knowledge Management
                            </span>
                        </div>

                        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">
                            Document Management
                        </h1>

                        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                            Upload, organize, process, and manage your enterprise
                            knowledge documents in one place.
                        </p>
                    </div>

                    <button
                        onClick={fetchDocuments}
                        disabled={loading}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <RefreshCw
                            size={16}
                            className={loading ? 'animate-spin' : ''}
                        />
                        Refresh
                    </button>
                </div>
            </div>

            {/* ------------------------------------------ */}
            {/* Statistics */}
            {/* ------------------------------------------ */}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    title="Total Documents"
                    value={total}
                    description="Documents in the inventory"
                    icon={FileText}
                    accent="cyan"
                />

                <StatCard
                    title="Processed"
                    value={processedCount}
                    description="Processed on this page"
                    icon={CheckCircle2}
                    accent="emerald"
                />

                <StatCard
                    title="Uploaded"
                    value={uploadedCount}
                    description="Awaiting processing on this page"
                    icon={UploadCloud}
                    accent="violet"
                />

                <StatCard
                    title="Failed"
                    value={failedCount}
                    description="Failed documents on this page"
                    icon={AlertCircle}
                    accent="amber"
                />
            </div>

            {/* ------------------------------------------ */}
            {/* Upload Section */}
            {/* ------------------------------------------ */}

            <section className="rounded-2xl border border-white/[0.07] bg-[#111c32] p-5 md:p-6">
                <div className="mb-5 flex items-center gap-3">
                    <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/10 p-2.5 text-cyan-300">
                        <FileUp size={20} />
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold text-white">
                            Upload New Document
                        </h2>

                        <p className="mt-1 text-xs text-slate-400">
                            Add a document to your enterprise knowledge base.
                        </p>
                    </div>
                </div>

                {/* Dropzone */}

                <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition ${
                        dragActive
                            ? 'border-cyan-400 bg-cyan-400/10'
                            : 'border-white/10 bg-[#0b1528] hover:border-cyan-400/40 hover:bg-cyan-400/[0.03]'
                    }`}
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.docx,.txt,.xlsx,.pptx"
                        onChange={handleFileInputChange}
                        className="hidden"
                    />

                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-400/10 text-cyan-300">
                        <UploadCloud size={27} />
                    </div>

                    {selectedFile ? (
                        <>
                            <p className="text-sm font-semibold text-white">
                                {selectedFile.name}
                            </p>

                            <p className="mt-2 text-xs text-slate-400">
                                {formatFileSize(selectedFile.size)}
                            </p>
                        </>
                    ) : (
                        <>
                            <p className="text-sm font-semibold text-white">
                                Drag and drop your document here
                            </p>

                            <p className="mt-2 text-xs text-slate-400">
                                or{' '}
                                <span className="font-semibold text-cyan-300">
                                    browse files
                                </span>
                            </p>
                        </>
                    )}

                    <p className="mt-4 text-xs text-slate-500">
                        Supported formats: PDF, DOCX, TXT, XLSX, PPTX
                    </p>
                </div>

                {/* Selected file */}

                {selectedFile && (
                    <div className="mt-4 flex items-center justify-between rounded-xl border border-cyan-400/20 bg-cyan-400/[0.05] p-3">
                        <div className="flex min-w-0 items-center gap-3">
                            <File size={18} className="shrink-0 text-cyan-300" />

                            <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-white">
                                    {selectedFile.name}
                                </p>

                                <p className="text-xs text-slate-400">
                                    {formatFileSize(selectedFile.size)}
                                </p>
                            </div>
                        </div>

                        <button
                            onClick={(event) => {
                                event.stopPropagation()
                                clearSelectedFile()
                            }}
                            disabled={uploading}
                            className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                            title="Remove selected file"
                        >
                            <X size={17} />
                        </button>
                    </div>
                )}

                {/* Upload metadata */}

                <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div>
                        <label className={labelClass}>
                            Department
                        </label>

                        <input
                            type="text"
                            value={uploadDepartment}
                            onChange={(event) =>
                                setUploadDepartment(event.target.value)
                            }
                            placeholder="e.g. Engineering"
                            className={inputClass}
                            disabled={uploading}
                        />
                    </div>

                    <div>
                        <label className={labelClass}>
                            Access Level
                        </label>

                        <select
                            value={uploadAccessLevel}
                            onChange={(event) =>
                                setUploadAccessLevel(event.target.value)
                            }
                            className={inputClass}
                            disabled={uploading}
                        >
                            <option value="employee">Employee</option>
                            <option value="department">Department</option>
                            <option value="admin">Admin</option>
                        </select>
                    </div>

                    <div>
                        <label className={labelClass}>
                            Uploaded By
                        </label>

                        <input
                            type="text"
                            value={uploadBy}
                            onChange={(event) =>
                                setUploadBy(event.target.value)
                            }
                            placeholder="Enter uploader name"
                            className={inputClass}
                            disabled={uploading}
                        />
                    </div>
                </div>

                {/* Upload progress */}

                {uploading && (
                    <div className="mt-5">
                        <div className="mb-2 flex justify-between text-xs">
                            <span className="text-slate-400">
                                Uploading document...
                            </span>

                            <span className="font-semibold text-cyan-300">
                                {uploadProgress}%
                            </span>
                        </div>

                        <div className="h-2 overflow-hidden rounded-full bg-[#0b1528]">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-300"
                                style={{ width: `${uploadProgress}%` }}
                            />
                        </div>
                    </div>
                )}

                {/* Upload messages */}

                {uploadMessage && (
                    <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-300">
                        <CheckCircle2 size={17} />
                        {uploadMessage}
                    </div>
                )}

                {uploadError && (
                    <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-300">
                        <AlertCircle size={17} />
                        {uploadError}
                    </div>
                )}

                {/* Upload button */}

                <div className="mt-5 flex justify-end">
                    <button
                        onClick={handleUpload}
                        disabled={!selectedFile || uploading}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-950/30 transition hover:from-cyan-400 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        {uploading ? (
                            <>
                                <Loader2 size={17} className="animate-spin" />
                                Uploading...
                            </>
                        ) : (
                            <>
                                <UploadCloud size={17} />
                                Upload Document
                            </>
                        )}
                    </button>
                </div>
            </section>

            {/* ------------------------------------------ */}
            {/* Document Inventory */}
            {/* ------------------------------------------ */}

            <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#111c32]">
                {/* Inventory header */}

                <div className="flex flex-col justify-between gap-3 border-b border-white/[0.07] p-5 md:flex-row md:items-center">
                    <div>
                        <h2 className="text-lg font-semibold text-white">
                            Document Inventory
                        </h2>

                        <p className="mt-1 text-xs text-slate-400">
                            Search and manage uploaded knowledge documents.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-slate-400">
                        <FileText size={15} className="text-cyan-300" />
                        {total} total documents
                    </div>
                </div>

                {/* Search and filters */}

                <div className="space-y-4 border-b border-white/[0.07] p-5">
                    <form
                        onSubmit={handleSearch}
                        className="flex flex-col gap-3 sm:flex-row"
                    >
                        <div className="relative flex-1">
                            <Search
                                size={17}
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                            />

                            <input
                                type="text"
                                value={searchInput}
                                onChange={(event) =>
                                    setSearchInput(event.target.value)
                                }
                                placeholder="Search by filename or document ID..."
                                className={`${inputClass} pl-10`}
                            />
                        </div>

                        <button
                            type="submit"
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:from-cyan-400 hover:to-blue-500"
                        >
                            <Search size={16} />
                            Search
                        </button>
                    </form>

                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                            <Filter size={15} className="text-cyan-300" />
                            Filters
                        </div>

                        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
                            <select
                                value={statusFilter}
                                onChange={handleFilterChange(setStatusFilter)}
                                className={inputClass}
                            >
                                <option value="">All Statuses</option>
                                <option value="uploaded">Uploaded</option>
                                <option value="processing">Processing</option>
                                <option value="processed">Processed</option>
                                <option value="failed">Failed</option>
                            </select>

                            <input
                                type="text"
                                value={departmentFilter}
                                onChange={handleFilterChange(setDepartmentFilter)}
                                placeholder="Filter by department"
                                className={inputClass}
                            />

                            <select
                                value={fileTypeFilter}
                                onChange={handleFilterChange(setFileTypeFilter)}
                                className={inputClass}
                            >
                                <option value="">All File Types</option>
                                <option value="pdf">PDF</option>
                                <option value="docx">DOCX</option>
                                <option value="txt">TXT</option>
                                <option value="xlsx">XLSX</option>
                                <option value="pptx">PPTX</option>
                            </select>
                        </div>

                        <button
                            onClick={clearFilters}
                            className="shrink-0 rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-cyan-400/30 hover:bg-cyan-400/5 hover:text-cyan-300"
                        >
                            Clear Filters
                        </button>
                    </div>
                </div>

                {/* API error */}

                {error && (
                    <div className="m-5 flex items-start gap-3 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300">
                        <AlertCircle size={18} className="mt-0.5 shrink-0" />

                        <div className="flex-1">
                            <p className="font-semibold">
                                Unable to load documents
                            </p>

                            <p className="mt-1 text-xs text-red-300/80">
                                {error}
                            </p>
                        </div>

                        <button
                            onClick={fetchDocuments}
                            className="text-xs font-semibold underline"
                        >
                            Retry
                        </button>
                    </div>
                )}

                {/* Table */}

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[850px] text-left">
                        <thead className="bg-[#0b1528]">
                            <tr className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                <th className="px-5 py-4">Document</th>
                                <th className="px-5 py-4">Type</th>
                                <th className="px-5 py-4">Department</th>
                                <th className="px-5 py-4">Size</th>
                                <th className="px-5 py-4">Status</th>
                                <th className="px-5 py-4">Uploaded</th>
                                <th className="px-5 py-4 text-right">Actions</th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-white/[0.06]">
                            {loading ? (
                                <tr>
                                    <td colSpan="7" className="px-5 py-16 text-center">
                                        <div className="flex flex-col items-center gap-3">
                                            <Loader2
                                                size={25}
                                                className="animate-spin text-cyan-300"
                                            />

                                            <p className="text-sm text-slate-400">
                                                Loading documents...
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : documents.length === 0 ? (
                                <tr>
                                    <td colSpan="7" className="px-5 py-16 text-center">
                                        <div className="flex flex-col items-center gap-3">
                                            <div className="rounded-2xl bg-slate-400/10 p-4 text-slate-400">
                                                <FileText size={25} />
                                            </div>

                                            <p className="text-sm font-semibold text-white">
                                                No documents found
                                            </p>

                                            <p className="text-xs text-slate-500">
                                                Try changing your search or filters,
                                                or upload a new document.
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                documents.map((doc) => (
                                    <tr
                                        key={doc.document_id}
                                        className="transition hover:bg-white/[0.03]"
                                    >
                                        <td className="px-5 py-4">
                                            <div className="flex max-w-[260px] items-center gap-3">
                                                <div className="rounded-xl border border-cyan-400/15 bg-cyan-400/[0.08] p-2.5 text-cyan-300">
                                                    <FileText size={18} />
                                                </div>

                                                <div className="min-w-0">
                                                    <p
                                                        className="truncate text-sm font-semibold text-slate-100"
                                                        title={doc.filename}
                                                    >
                                                        {doc.filename}
                                                    </p>

                                                    <p
                                                        className="mt-1 truncate text-[11px] text-slate-500"
                                                        title={doc.document_id}
                                                    >
                                                        {doc.document_id}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>

                                        <td className="px-5 py-4">
                                            <span className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-xs font-medium uppercase text-slate-300">
                                                {doc.file_type || '—'}
                                            </span>
                                        </td>

                                        <td className="px-5 py-4 text-sm text-slate-300">
                                            {doc.department || '—'}
                                        </td>

                                        <td className="px-5 py-4 text-sm text-slate-300">
                                            {formatFileSize(doc.file_size)}
                                        </td>

                                        <td className="px-5 py-4">
                                            <StatusBadge status={doc.status} />
                                        </td>

                                        <td className="px-5 py-4 text-xs text-slate-400">
                                            {formatDate(doc.created_at)}
                                        </td>

                                        <td className="px-5 py-4">
                                            <div className="flex items-center justify-end gap-2">
                                                <button
                                                    onClick={() =>
                                                        handleViewDetails(doc.document_id)
                                                    }
                                                    title="View details"
                                                    className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-2 text-slate-300 transition hover:border-cyan-400/30 hover:bg-cyan-400/10 hover:text-cyan-300"
                                                >
                                                    <Eye size={16} />
                                                </button>

                                                <button
                                                    onClick={() =>
                                                        handleProcessDocument(doc.document_id)
                                                    }
                                                    disabled={
                                                        processingId === doc.document_id ||
                                                        doc.status?.toLowerCase() === 'processing'
                                                    }
                                                    title="Process document"
                                                    className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-2 text-emerald-300 transition hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-40"
                                                >
                                                    {processingId === doc.document_id ? (
                                                        <Loader2
                                                            size={16}
                                                            className="animate-spin"
                                                        />
                                                    ) : (
                                                        <Play size={16} />
                                                    )}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}

                <div className="flex flex-col justify-between gap-3 border-t border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center">
                    <p className="text-xs text-slate-400">
                        Showing{' '}
                        <span className="font-semibold text-white">
                            {total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}
                        </span>
                        {' '}to{' '}
                        <span className="font-semibold text-white">
                            {Math.min(page * PAGE_SIZE, total)}
                        </span>
                        {' '}of{' '}
                        <span className="font-semibold text-white">
                            {total}
                        </span>
                        {' '}documents
                    </p>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setPage((current) => Math.max(1, current - 1))}
                            disabled={page <= 1 || loading}
                            className="rounded-lg border border-white/10 p-2 text-slate-300 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
                        >
                            <ChevronLeft size={17} />
                        </button>

                        <span className="px-3 text-xs font-medium text-slate-300">
                            Page {page} of {totalPages}
                        </span>

                        <button
                            onClick={() =>
                                setPage((current) =>
                                    Math.min(totalPages, current + 1)
                                )
                            }
                            disabled={page >= totalPages || loading}
                            className="rounded-lg border border-white/10 p-2 text-slate-300 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
                        >
                            <ChevronRight size={17} />
                        </button>
                    </div>
                </div>
            </section>

            {/* ------------------------------------------ */}
            {/* Document Details Modal */}
            {/* ------------------------------------------ */}

            {(detailLoading || selectedDocument) && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
                    onClick={closeDetails}
                >
                    <div
                        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#111c32] shadow-2xl shadow-black/40"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-white/[0.07] p-5">
                            <div className="flex items-center gap-3">
                                <div className="rounded-xl bg-cyan-400/10 p-2.5 text-cyan-300">
                                    <FileText size={20} />
                                </div>

                                <div>
                                    <h3 className="font-semibold text-white">
                                        Document Details
                                    </h3>

                                    <p className="mt-1 text-xs text-slate-400">
                                        Document metadata and processing information
                                    </p>
                                </div>
                            </div>

                            <button
                                onClick={closeDetails}
                                className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
                            >
                                <X size={19} />
                            </button>
                        </div>

                        {detailLoading ? (
                            <div className="flex flex-col items-center gap-3 p-12">
                                <Loader2
                                    size={26}
                                    className="animate-spin text-cyan-300"
                                />

                                <p className="text-sm text-slate-400">
                                    Loading document details...
                                </p>
                            </div>
                        ) : selectedDocument ? (
                            <div className="space-y-5 p-5">
                                <div className="rounded-xl border border-cyan-400/15 bg-cyan-400/[0.05] p-4">
                                    <p className="text-xs text-slate-400">
                                        Filename
                                    </p>

                                    <p className="mt-2 break-all text-base font-semibold text-white">
                                        {selectedDocument.filename}
                                    </p>

                                    <div className="mt-3">
                                        <StatusBadge
                                            status={selectedDocument.status}
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    {[
                                        ['Document ID', selectedDocument.document_id],
                                        ['File Type', selectedDocument.file_type],
                                        ['File Size', formatFileSize(selectedDocument.file_size)],
                                        ['Department', selectedDocument.department],
                                        ['Access Level', selectedDocument.access_level],
                                        ['Uploaded By', selectedDocument.uploaded_by],
                                        ['Text Length', selectedDocument.text_length],
                                        ['Chunks Count', selectedDocument.chunks_count],
                                        ['Created At', formatDate(selectedDocument.created_at)],
                                        ['Updated At', formatDate(selectedDocument.updated_at)],
                                    ].map(([label, value]) => (
                                        <div
                                            key={label}
                                            className="rounded-xl border border-white/[0.07] bg-[#0b1528] p-4"
                                        >
                                            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                                                {label}
                                            </p>

                                            <p className="mt-2 break-all text-sm font-medium text-slate-200">
                                                {value === null ||
                                                value === undefined ||
                                                value === ''
                                                    ? '—'
                                                    : value}
                                            </p>
                                        </div>
                                    ))}
                                </div>

                                {selectedDocument.processing_error && (
                                    <div className="rounded-xl border border-red-400/20 bg-red-400/10 p-4">
                                        <div className="flex items-center gap-2 text-sm font-semibold text-red-300">
                                            <AlertCircle size={17} />
                                            Processing Error
                                        </div>

                                        <p className="mt-2 break-words text-xs leading-relaxed text-red-300/80">
                                            {selectedDocument.processing_error}
                                        </p>
                                    </div>
                                )}

                                <div className="flex flex-col-reverse gap-3 border-t border-white/[0.07] pt-5 sm:flex-row sm:justify-end">
                                    <button
                                        onClick={closeDetails}
                                        className="rounded-xl border border-white/10 px-5 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-white/[0.06]"
                                    >
                                        Close
                                    </button>

                                    <button
                                        onClick={() =>
                                            handleProcessDocument(
                                                selectedDocument.document_id
                                            )
                                        }
                                        disabled={
                                            processingId === selectedDocument.document_id ||
                                            selectedDocument.status?.toLowerCase() === 'processing'
                                        }
                                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:from-cyan-400 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        {processingId === selectedDocument.document_id ? (
                                            <>
                                                <Loader2
                                                    size={16}
                                                    className="animate-spin"
                                                />
                                                Processing...
                                            </>
                                        ) : (
                                            <>
                                                <Play size={16} />
                                                Process Document
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        ) : null}
                    </div>
                </div>
            )}
        </div>
    )
}
